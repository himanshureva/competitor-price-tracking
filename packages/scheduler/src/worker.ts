import type {
  CompetitorAdapter,
  CompetitorId,
  RawCompetitorPayload,
  SkuHint,
} from "./adapter-contract.js";
import { CircuitBreakerRegistry, CircuitBreaker } from "./circuit-breaker.js";
import { ConcurrencyRegistry } from "./concurrency.js";
import { CircuitOpenError, httpStatusOf } from "./errors.js";
import {
  IdempotencyGuard,
  stableScopeJobKey,
  type IdempotencyStore,
  InMemoryIdempotencyStore,
} from "./idempotency.js";
import { applyStartJitter } from "./jitter.js";
import type { MetricsSink } from "./metrics.js";
import type { Cadence, FairJobQueue, QueuedFetchJob } from "./queue.js";
import { withRetry } from "./retry.js";
import {
  competitorConfig,
  type PilotScheduleConfig,
} from "./schedule-config.js";
import { delay, TokenBucket } from "./token-bucket.js";

export interface FetchResult {
  enqueueId: string;
  jobId: string;
  competitor: CompetitorId;
  cityId: string;
  warehouseOrStoreId?: string | null;
  outcome:
    | "success"
    | "failure"
    | "skipped_idempotent"
    | "circuit_open"
    | "heartbeat";
  raw?: RawCompetitorPayload;
  contentHash?: string;
  latencyMs: number;
  error?: unknown;
}

export interface ObservationHandler {
  /**
   * Called when a fetch produced new content (or a freshness heartbeat).
   * Downstream should normalize → match → store.
   */
  onObservation(input: {
    raw: RawCompetitorPayload;
    contentHash: string;
    heartbeat: boolean;
    cadence: Cadence;
  }): Promise<void> | void;
}

export interface FetchWorkerOptions {
  schedule: PilotScheduleConfig;
  adapters: Map<CompetitorId, CompetitorAdapter> | Record<string, CompetitorAdapter>;
  metrics: MetricsSink;
  queue: FairJobQueue;
  observationHandler?: ObservationHandler;
  idempotencyStore?: IdempotencyStore;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
}

function asAdapterMap(
  adapters: FetchWorkerOptions["adapters"],
): Map<string, CompetitorAdapter> {
  if (adapters instanceof Map) return adapters;
  return new Map(Object.entries(adapters));
}

/**
 * Executes queued fetch jobs with token-bucket rate limits, concurrency caps,
 * retries on 429/403, circuit breaker, and idempotency.
 */
export class FetchWorker {
  private readonly adapters: Map<string, CompetitorAdapter>;
  private readonly buckets = new Map<string, TokenBucket>();
  private readonly circuits: CircuitBreakerRegistry;
  private readonly concurrency: ConcurrencyRegistry;
  private readonly idempotency: IdempotencyGuard;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly random: () => number;
  private lastRequestAt = new Map<string, number>();
  private running = false;
  private stopRequested = false;

  constructor(private readonly opts: FetchWorkerOptions) {
    this.adapters = asAdapterMap(opts.adapters);
    this.sleep = opts.sleep ?? delay;
    this.now = opts.now ?? (() => Date.now());
    this.random = opts.random ?? Math.random;

    this.circuits = new CircuitBreakerRegistry((key) => {
      const cfg = competitorConfig(this.opts.schedule, key);
      return { ...cfg.circuitBreaker };
    }, this.now);

    this.concurrency = new ConcurrencyRegistry((key) => {
      const cfg = competitorConfig(this.opts.schedule, key);
      return cfg.maxConcurrent;
    });

    const heartbeatMs =
      this.opts.schedule.heartbeatUnchangedObservationHours * 3600 * 1000;
    this.idempotency = new IdempotencyGuard(
      opts.idempotencyStore ?? new InMemoryIdempotencyStore(),
      heartbeatMs,
      this.now,
    );
  }

  private bucketFor(competitor: string): TokenBucket {
    let b = this.buckets.get(competitor);
    if (!b) {
      const cfg = competitorConfig(this.opts.schedule, competitor);
      b = new TokenBucket({
        ...cfg.tokenBucket,
        now: this.now,
      });
      this.buckets.set(competitor, b);
    }
    return b;
  }

  private circuitFor(competitor: string): CircuitBreaker {
    return this.circuits.get(competitor);
  }

  async processOne(item: QueuedFetchJob): Promise<FetchResult> {
    const { job, cadence } = item;
    const competitor = String(job.competitor);
    const cfg = competitorConfig(this.opts.schedule, competitor);
    const started = this.now();

    const circuit = this.circuitFor(competitor);
    if (!circuit.allow()) {
      const opensAt = circuit.opensUntil() ?? this.now();
      const result: FetchResult = {
        enqueueId: item.enqueueId,
        jobId: job.jobId,
        competitor: job.competitor,
        cityId: job.cityId,
        warehouseOrStoreId: job.warehouseOrStoreId,
        outcome: "circuit_open",
        latencyMs: this.now() - started,
        error: new CircuitOpenError(competitor, opensAt),
      };
      this.opts.metrics.record({
        competitor: job.competitor,
        cityId: job.cityId,
        warehouseOrStoreId: job.warehouseOrStoreId,
        jobId: job.jobId,
        outcome: "circuit_open",
        latencyMs: result.latencyMs,
        errorClass: "CircuitOpenError",
        at: new Date(this.now()).toISOString(),
      });
      return result;
    }

    const release = await this.concurrency.get(competitor).acquire();
    try {
      // Politeness: min delay between requests + start jitter
      const last = this.lastRequestAt.get(competitor) ?? 0;
      const since = this.now() - last;
      if (since < cfg.minDelayMs) {
        await this.sleep(cfg.minDelayMs - since);
      }
      await applyStartJitter(cfg.jitterMs, this.sleep, this.random);

      await this.bucketFor(competitor).take(1, this.sleep);
      this.lastRequestAt.set(competitor, this.now());

      const adapter = this.adapters.get(competitor);
      if (!adapter) {
        throw new Error(`No adapter registered for competitor "${competitor}"`);
      }

      const raw = await withRetry(() => adapter.fetch(job), {
        ...cfg.retry,
        sleep: this.sleep,
        random: this.random,
      });

      // Enforce city/warehouse pinning from job scope
      if (raw.cityId !== job.cityId) {
        throw new Error(
          `Payload cityId "${raw.cityId}" does not match job scope "${job.cityId}"`,
        );
      }
      const jobWh = job.warehouseOrStoreId ?? null;
      const rawWh = raw.warehouseOrStoreId ?? null;
      if (jobWh != null && rawWh != null && jobWh !== rawWh) {
        throw new Error(
          `Payload warehouse "${rawWh}" does not match job pin "${jobWh}"`,
        );
      }

      const scopeKey = stableScopeJobKey(
        competitor,
        job.cityId,
        job.warehouseOrStoreId,
        cadence,
      );
      const decision = this.idempotency.decide(job.jobId, raw, scopeKey);

      circuit.recordSuccess();
      const latencyMs = this.now() - started;

      if (decision.duplicate && !decision.emitHeartbeat) {
        this.opts.metrics.record({
          competitor: job.competitor,
          cityId: job.cityId,
          warehouseOrStoreId: job.warehouseOrStoreId,
          jobId: job.jobId,
          outcome: "skipped_idempotent",
          latencyMs,
          contentHash: decision.contentHash,
          at: new Date(this.now()).toISOString(),
        });
        return {
          enqueueId: item.enqueueId,
          jobId: job.jobId,
          competitor: job.competitor,
          cityId: job.cityId,
          warehouseOrStoreId: job.warehouseOrStoreId,
          outcome: "skipped_idempotent",
          raw,
          contentHash: decision.contentHash,
          latencyMs,
        };
      }

      await this.opts.observationHandler?.onObservation({
        raw,
        contentHash: decision.contentHash,
        heartbeat: decision.duplicate && decision.emitHeartbeat,
        cadence,
      });

      this.opts.metrics.record({
        competitor: job.competitor,
        cityId: job.cityId,
        warehouseOrStoreId: job.warehouseOrStoreId,
        jobId: job.jobId,
        outcome: "success",
        latencyMs,
        contentHash: decision.contentHash,
        at: new Date(this.now()).toISOString(),
      });

      return {
        enqueueId: item.enqueueId,
        jobId: job.jobId,
        competitor: job.competitor,
        cityId: job.cityId,
        warehouseOrStoreId: job.warehouseOrStoreId,
        outcome: decision.duplicate ? "heartbeat" : "success",
        raw,
        contentHash: decision.contentHash,
        latencyMs,
      };
    } catch (error) {
      circuit.recordFailure();
      const latencyMs = this.now() - started;
      const status = httpStatusOf(error);
      this.opts.metrics.record({
        competitor: job.competitor,
        cityId: job.cityId,
        warehouseOrStoreId: job.warehouseOrStoreId,
        jobId: job.jobId,
        outcome: "failure",
        latencyMs,
        status,
        errorClass: error instanceof Error ? error.name : "Error",
        at: new Date(this.now()).toISOString(),
      });
      return {
        enqueueId: item.enqueueId,
        jobId: job.jobId,
        competitor: job.competitor,
        cityId: job.cityId,
        warehouseOrStoreId: job.warehouseOrStoreId,
        outcome: "failure",
        latencyMs,
        error,
      };
    } finally {
      release();
    }
  }

  /** Drain ready queue items until empty or stop requested. */
  async drain(opts?: { maxJobs?: number }): Promise<FetchResult[]> {
    const results: FetchResult[] = [];
    const max = opts?.maxJobs ?? Number.POSITIVE_INFINITY;
    while (results.length < max && !this.stopRequested) {
      const item = this.opts.queue.dequeueReady(this.now());
      if (!item) break;
      results.push(await this.processOne(item));
    }
    return results;
  }

  /** Loop: poll queue and process. */
  async runLoop(opts?: {
    pollIntervalMs?: number;
    parallel?: number;
  }): Promise<void> {
    if (this.running) throw new Error("FetchWorker already running");
    this.running = true;
    this.stopRequested = false;
    const poll = opts?.pollIntervalMs ?? 200;
    const parallel = Math.max(1, opts?.parallel ?? 2);

    try {
      while (!this.stopRequested) {
        const batch: Promise<FetchResult>[] = [];
        for (let i = 0; i < parallel; i++) {
          const item = this.opts.queue.dequeueReady(this.now());
          if (!item) break;
          batch.push(this.processOne(item));
        }
        if (batch.length === 0) {
          await this.sleep(poll);
          continue;
        }
        await Promise.all(batch);
      }
    } finally {
      this.running = false;
    }
  }

  stop(): void {
    this.stopRequested = true;
  }

  circuitSnapshots(): Record<string, ReturnType<CircuitBreaker["snapshot"]>> {
    return this.circuits.snapshotAll();
  }
}

export interface PlanAndEnqueueOptions {
  schedule: PilotScheduleConfig;
  adapters: Map<CompetitorId, CompetitorAdapter> | Record<string, CompetitorAdapter>;
  queue: FairJobQueue;
  cadence: Cadence;
  /** Override city pin (defaults to pilot). */
  cityId?: string;
  warehouseOrStoreId?: string | null;
  catalogHints?: SkuHint[];
  /** When true, skip start-jitter deferral (manual / test enqueue). */
  immediate?: boolean;
  now?: () => number;
  random?: () => number;
}

/**
 * Ask each enabled adapter to planJobs for the pinned city/warehouse, then enqueue.
 */
export function planAndEnqueue(opts: PlanAndEnqueueOptions): number {
  const adapters = asAdapterMap(opts.adapters);
  const now = opts.now ?? (() => Date.now());
  const random = opts.random ?? Math.random;
  const cityId = opts.cityId ?? opts.schedule.pilotCityId;
  const warehouseOrStoreId =
    opts.warehouseOrStoreId !== undefined
      ? opts.warehouseOrStoreId
      : opts.schedule.warehouseOrStoreId;
  const hints = opts.catalogHints ?? [];

  let enqueued = 0;
  for (const [competitor, adapter] of adapters) {
    const cfg = opts.schedule.competitors[competitor];
    if (!cfg?.enabled) continue;

    const jobs = adapter.planJobs(
      { cityId, warehouseOrStoreId },
      hints,
    );

    for (const job of jobs) {
      // Ensure city/warehouse pinning is on the job even if adapter omits
      const pinned = {
        ...job,
        cityId: job.cityId || cityId,
        warehouseOrStoreId: job.warehouseOrStoreId ?? warehouseOrStoreId,
      };
      const jitter = opts.immediate
        ? 0
        : cfg.jitterMs.min +
          random() * Math.max(0, cfg.jitterMs.max - cfg.jitterMs.min);
      opts.queue.enqueue(pinned, {
        cadence: opts.cadence,
        notBeforeMs: now() + Math.floor(jitter),
        now: now(),
      });
      enqueued += 1;
    }
  }
  return enqueued;
}
