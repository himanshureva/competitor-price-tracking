import type {
  CompetitorAdapter,
  CompetitorId,
  SkuHint,
} from "./adapter-contract.js";
import { cronMatchesInZone } from "./cron.js";
import {
  InMemoryMetrics,
  type MetricsSink,
  type MetricsSnapshot,
} from "./metrics.js";
import { FairJobQueue, type Cadence } from "./queue.js";
import {
  enabledCompetitors,
  type PilotScheduleConfig,
  loadPilotSchedule,
} from "./schedule-config.js";
import { delay } from "./token-bucket.js";
import {
  FetchWorker,
  planAndEnqueue,
  type FetchResult,
  type ObservationHandler,
} from "./worker.js";
import type { IdempotencyStore } from "./idempotency.js";

export interface SchedulerDeps {
  schedule?: PilotScheduleConfig;
  adapters: Map<CompetitorId, CompetitorAdapter> | Record<string, CompetitorAdapter>;
  metrics?: MetricsSink & { snapshot?: () => MetricsSnapshot };
  observationHandler?: ObservationHandler;
  idempotencyStore?: IdempotencyStore;
  catalogHintsProvider?: () => SkuHint[] | Promise<SkuHint[]>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
}

export interface TickResult {
  at: string;
  planned: { cadence: Cadence; competitor: string; enqueued: number }[];
  processed: FetchResult[];
}

/**
 * Cron-driven scheduler: on each tick, enqueue competitor × city jobs for
 * matching cron expressions, then drain the fair queue via FetchWorker.
 */
export class Scheduler {
  readonly schedule: PilotScheduleConfig;
  readonly queue: FairJobQueue;
  readonly metrics: MetricsSink & { snapshot?: () => MetricsSnapshot };
  readonly worker: FetchWorker;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly lastFired = new Map<string, string>();
  private stopRequested = false;
  private running = false;

  constructor(private readonly deps: SchedulerDeps) {
    this.schedule = deps.schedule ?? loadPilotSchedule();
    this.queue = new FairJobQueue();
    this.metrics = deps.metrics ?? new InMemoryMetrics({ now: deps.now });
    this.sleep = deps.sleep ?? delay;
    this.now = deps.now ?? (() => Date.now());
    this.random = deps.random ?? Math.random;
    this.worker = new FetchWorker({
      schedule: this.schedule,
      adapters: deps.adapters,
      metrics: this.metrics,
      queue: this.queue,
      observationHandler: deps.observationHandler,
      idempotencyStore: deps.idempotencyStore,
      sleep: this.sleep,
      now: this.now,
      random: this.random,
    });
  }

  /**
   * Evaluate cron schedules for the pilot city and enqueue due jobs.
   * Dedupes within the same timezone minute so a fast poll loop doesn't double-fire.
   */
  async enqueueDueJobs(instant: Date = new Date(this.now())): Promise<
    { cadence: Cadence; competitor: string; enqueued: number }[]
  > {
    const planned: { cadence: Cadence; competitor: string; enqueued: number }[] =
      [];
    const hints = (await this.deps.catalogHintsProvider?.()) ?? [];
    const tz = this.schedule.defaultTimezone;

    for (const competitor of enabledCompetitors(this.schedule)) {
      const cfg = this.schedule.competitors[competitor]!;
      const cadences: { cadence: Cadence; cron: string }[] = [
        { cadence: "priority", cron: cfg.priorityCron },
        { cadence: "full", cron: cfg.fullCatalogCron },
      ];

      for (const { cadence, cron } of cadences) {
        if (!cronMatchesInZone(cron, instant, tz)) continue;

        const fireKey = `${competitor}:${cadence}:${minuteKey(instant, tz)}`;
        if (this.lastFired.get(fireKey) === fireKey) continue;
        this.lastFired.set(fireKey, fireKey);

        const adapters =
          this.deps.adapters instanceof Map
            ? new Map(
                [...this.deps.adapters.entries()].filter(
                  ([id]) => id === competitor,
                ),
              )
            : Object.fromEntries(
                Object.entries(this.deps.adapters).filter(
                  ([id]) => id === competitor,
                ),
              );

        const enqueued = planAndEnqueue({
          schedule: this.schedule,
          adapters,
          queue: this.queue,
          cadence,
          catalogHints: cadence === "priority" ? hints : hints,
          now: this.now,
          random: this.random,
        });
        planned.push({ cadence, competitor, enqueued });
      }
    }

    return planned;
  }

  /** One scheduler tick: enqueue due cron jobs, then drain the queue. */
  async tick(opts?: { maxJobs?: number }): Promise<TickResult> {
    const at = new Date(this.now()).toISOString();
    const planned = await this.enqueueDueJobs();
    const processed = await this.worker.drain({ maxJobs: opts?.maxJobs });
    return { at, planned, processed };
  }

  /**
   * Manually enqueue a competitor × city batch (e.g. ops trigger / tests),
   * bypassing cron matching.
   */
  enqueueNow(opts: {
    cadence?: Cadence;
    competitors?: CompetitorId[];
    catalogHints?: SkuHint[];
  } = {}): number {
    const cadence = opts.cadence ?? "priority";
    const wanted = new Set(
      opts.competitors ?? enabledCompetitors(this.schedule),
    );
    const adapters =
      this.deps.adapters instanceof Map
        ? new Map(
            [...this.deps.adapters.entries()].filter(([id]) => wanted.has(id)),
          )
        : Object.fromEntries(
            Object.entries(this.deps.adapters).filter(([id]) =>
              wanted.has(id as CompetitorId),
            ),
          );

    return planAndEnqueue({
      schedule: this.schedule,
      adapters,
      queue: this.queue,
      cadence,
      catalogHints: opts.catalogHints ?? [],
      immediate: true,
      now: this.now,
      random: this.random,
    });
  }

  async run(opts?: {
    tickIntervalMs?: number;
    maxJobsPerTick?: number;
  }): Promise<void> {
    if (this.running) throw new Error("Scheduler already running");
    this.running = true;
    this.stopRequested = false;
    const interval = opts?.tickIntervalMs ?? 15_000;

    try {
      while (!this.stopRequested) {
        await this.tick({ maxJobs: opts?.maxJobsPerTick });
        await this.sleep(interval);
      }
    } finally {
      this.running = false;
    }
  }

  stop(): void {
    this.stopRequested = true;
    this.worker.stop();
  }

  health(): {
    queueSize: number;
    circuits: ReturnType<FetchWorker["circuitSnapshots"]>;
    metrics?: MetricsSnapshot;
  } {
    return {
      queueSize: this.queue.size,
      circuits: this.worker.circuitSnapshots(),
      metrics: this.metrics.snapshot?.(),
    };
  }
}

function minuteKey(instant: Date, timeZone: string): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return fmt.format(instant);
}
