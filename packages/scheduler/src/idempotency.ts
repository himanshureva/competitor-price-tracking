import { createHash } from "node:crypto";
import type { RawCompetitorPayload } from "./adapter-contract.js";

export interface IdempotencyRecord {
  fetchJobId: string;
  contentHash: string;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Last time we emitted a heartbeat observation despite unchanged content. */
  lastHeartbeatAt?: string | null;
}

export interface IdempotencyDecision {
  /** True when content matches a prior successful fetch for this job key. */
  duplicate: boolean;
  /** True when a freshness heartbeat should still be written. */
  emitHeartbeat: boolean;
  contentHash: string;
  previous: IdempotencyRecord | null;
}

export interface IdempotencyStore {
  get(fetchJobId: string): IdempotencyRecord | undefined;
  put(record: IdempotencyRecord): void;
}

export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly map = new Map<string, IdempotencyRecord>();

  get(fetchJobId: string): IdempotencyRecord | undefined {
    return this.map.get(fetchJobId);
  }

  put(record: IdempotencyRecord): void {
    this.map.set(record.fetchJobId, record);
  }

  clear(): void {
    this.map.clear();
  }
}

/**
 * Stable content hash for raw payloads. Prefer adapter-provided
 * `provenance.contentHash` when present.
 */
export function hashPayload(raw: RawCompetitorPayload): string {
  if (raw.provenance.contentHash) {
    return raw.provenance.contentHash;
  }
  const canonical = JSON.stringify({
    competitor: raw.competitor,
    cityId: raw.cityId,
    warehouseOrStoreId: raw.warehouseOrStoreId ?? null,
    strategy: raw.strategy,
    body: raw.body,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

/**
 * Idempotency via fetch_job_id + optional content hash.
 *
 * - Same job id + same hash → skip observation spam (duplicate).
 * - Optional daily heartbeat still marks freshness for SLAs.
 *
 * Note: adapters typically mint a unique jobId per planJobs call. For
 * content-level dedupe across runs, callers may pass a stable job key
 * (e.g. `${competitor}-${cityId}-priority`) via `stableJobKey`.
 */
export class IdempotencyGuard {
  constructor(
    private readonly store: IdempotencyStore,
    private readonly heartbeatUnchangedMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  decide(
    fetchJobId: string,
    raw: RawCompetitorPayload,
    stableJobKey?: string,
  ): IdempotencyDecision {
    const key = stableJobKey ?? fetchJobId;
    const contentHash = hashPayload(raw);
    const previous = this.store.get(key) ?? null;
    const nowIso = new Date(this.now()).toISOString();

    if (!previous || previous.contentHash !== contentHash) {
      this.store.put({
        fetchJobId: key,
        contentHash,
        firstSeenAt: previous?.firstSeenAt ?? nowIso,
        lastSeenAt: nowIso,
        lastHeartbeatAt: previous?.lastHeartbeatAt ?? null,
      });
      return {
        duplicate: false,
        emitHeartbeat: false,
        contentHash,
        previous,
      };
    }

    const lastBeat = previous.lastHeartbeatAt
      ? Date.parse(previous.lastHeartbeatAt)
      : Date.parse(previous.firstSeenAt);
    const emitHeartbeat =
      this.heartbeatUnchangedMs > 0 &&
      this.now() - lastBeat >= this.heartbeatUnchangedMs;

    this.store.put({
      ...previous,
      lastSeenAt: nowIso,
      lastHeartbeatAt: emitHeartbeat ? nowIso : previous.lastHeartbeatAt,
    });

    return {
      duplicate: true,
      emitHeartbeat,
      contentHash,
      previous,
    };
  }
}

/** Stable scope key for competitor × city × warehouse (content dedupe across ticks). */
export function stableScopeJobKey(
  competitor: string,
  cityId: string,
  warehouseOrStoreId?: string | null,
  cadence: "priority" | "full" = "priority",
): string {
  const wh = warehouseOrStoreId ?? "_";
  return `${competitor}:${cityId}:${wh}:${cadence}`;
}
