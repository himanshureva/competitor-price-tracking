import type { CompetitorId } from "./adapter-contract.js";

export type JobOutcome = "success" | "failure" | "skipped_idempotent" | "circuit_open";

export interface JobMetricEvent {
  competitor: CompetitorId;
  cityId: string;
  warehouseOrStoreId?: string | null;
  jobId: string;
  outcome: JobOutcome;
  /** Wall latency of the fetch attempt (including retries), ms. */
  latencyMs: number;
  status?: number;
  errorClass?: string;
  contentHash?: string;
  at: string;
}

export interface CompetitorCityHealth {
  competitor: CompetitorId;
  cityId: string;
  successCount: number;
  failureCount: number;
  skippedIdempotentCount: number;
  circuitOpenCount: number;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastLatencyMs: number | null;
  /** Age of last successful fetch in ms (null if never). */
  lastFetchAgeMs: number | null;
  avgLatencyMs: number | null;
}

export interface MetricsSink {
  record(event: JobMetricEvent): void;
}

export interface MetricsSnapshot {
  totals: {
    success: number;
    failure: number;
    skippedIdempotent: number;
    circuitOpen: number;
  };
  byCompetitorCity: CompetitorCityHealth[];
  recent: JobMetricEvent[];
}

function keyOf(competitor: string, cityId: string): string {
  return `${competitor}::${cityId}`;
}

/**
 * In-memory observability hooks: success/fail, latency, last fetch age.
 * Swap `MetricsSink` for Prometheus/Datadog in production.
 */
export class InMemoryMetrics implements MetricsSink {
  private readonly events: JobMetricEvent[] = [];
  private readonly health = new Map<
    string,
    {
      competitor: CompetitorId;
      cityId: string;
      successCount: number;
      failureCount: number;
      skippedIdempotentCount: number;
      circuitOpenCount: number;
      lastSuccessAt: string | null;
      lastFailureAt: string | null;
      lastLatencyMs: number | null;
      latencySumMs: number;
      latencySamples: number;
    }
  >();
  private readonly maxRecent: number;
  private readonly now: () => number;

  constructor(opts?: { maxRecent?: number; now?: () => number }) {
    this.maxRecent = opts?.maxRecent ?? 200;
    this.now = opts?.now ?? (() => Date.now());
  }

  record(event: JobMetricEvent): void {
    this.events.push(event);
    if (this.events.length > this.maxRecent) {
      this.events.splice(0, this.events.length - this.maxRecent);
    }

    const k = keyOf(event.competitor, event.cityId);
    let h = this.health.get(k);
    if (!h) {
      h = {
        competitor: event.competitor,
        cityId: event.cityId,
        successCount: 0,
        failureCount: 0,
        skippedIdempotentCount: 0,
        circuitOpenCount: 0,
        lastSuccessAt: null,
        lastFailureAt: null,
        lastLatencyMs: null,
        latencySumMs: 0,
        latencySamples: 0,
      };
      this.health.set(k, h);
    }

    h.lastLatencyMs = event.latencyMs;
    h.latencySumMs += event.latencyMs;
    h.latencySamples += 1;

    switch (event.outcome) {
      case "success":
        h.successCount += 1;
        h.lastSuccessAt = event.at;
        break;
      case "failure":
        h.failureCount += 1;
        h.lastFailureAt = event.at;
        break;
      case "skipped_idempotent":
        h.skippedIdempotentCount += 1;
        break;
      case "circuit_open":
        h.circuitOpenCount += 1;
        break;
    }
  }

  snapshot(): MetricsSnapshot {
    const now = this.now();
    const byCompetitorCity: CompetitorCityHealth[] = [];
    for (const h of this.health.values()) {
      const lastSuccessMs = h.lastSuccessAt
        ? Date.parse(h.lastSuccessAt)
        : NaN;
      byCompetitorCity.push({
        competitor: h.competitor,
        cityId: h.cityId,
        successCount: h.successCount,
        failureCount: h.failureCount,
        skippedIdempotentCount: h.skippedIdempotentCount,
        circuitOpenCount: h.circuitOpenCount,
        lastSuccessAt: h.lastSuccessAt,
        lastFailureAt: h.lastFailureAt,
        lastLatencyMs: h.lastLatencyMs,
        lastFetchAgeMs: Number.isFinite(lastSuccessMs)
          ? Math.max(0, now - lastSuccessMs)
          : null,
        avgLatencyMs:
          h.latencySamples > 0 ? h.latencySumMs / h.latencySamples : null,
      });
    }

    const totals = {
      success: 0,
      failure: 0,
      skippedIdempotent: 0,
      circuitOpen: 0,
    };
    for (const e of this.events) {
      if (e.outcome === "success") totals.success += 1;
      else if (e.outcome === "failure") totals.failure += 1;
      else if (e.outcome === "skipped_idempotent") totals.skippedIdempotent += 1;
      else if (e.outcome === "circuit_open") totals.circuitOpen += 1;
    }

    return {
      totals,
      byCompetitorCity,
      recent: [...this.events],
    };
  }
}

/** Fan-out sink for multiple backends. */
export class MultiMetricsSink implements MetricsSink {
  constructor(private readonly sinks: MetricsSink[]) {}

  record(event: JobMetricEvent): void {
    for (const s of this.sinks) s.record(event);
  }
}
