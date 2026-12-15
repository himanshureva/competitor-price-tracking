import type { FetchJob, SkuHint } from "./adapter-contract.js";

export type Cadence = "priority" | "full";

export interface QueuedFetchJob {
  /** Unique enqueue id (may differ from adapter jobId). */
  enqueueId: string;
  job: FetchJob;
  cadence: Cadence;
  /** Earliest time this job may start (jitter / min delay). */
  notBeforeMs: number;
  enqueuedAtMs: number;
  attempts: number;
}

/**
 * Fair in-memory job queue: round-robin across competitors, then FIFO.
 * Production can swap for Redis/SQS; interface stays the same.
 */
export class FairJobQueue {
  private readonly byCompetitor = new Map<string, QueuedFetchJob[]>();
  private rrOrder: string[] = [];
  private rrIndex = 0;
  private seq = 0;

  get size(): number {
    let n = 0;
    for (const q of this.byCompetitor.values()) n += q.length;
    return n;
  }

  enqueue(
    job: FetchJob,
    opts: {
      cadence: Cadence;
      notBeforeMs?: number;
      now?: number;
    },
  ): QueuedFetchJob {
    const now = opts.now ?? Date.now();
    const item: QueuedFetchJob = {
      enqueueId: `eq-${++this.seq}-${job.jobId}`,
      job,
      cadence: opts.cadence,
      notBeforeMs: opts.notBeforeMs ?? now,
      enqueuedAtMs: now,
      attempts: 0,
    };

    const key = String(job.competitor);
    let q = this.byCompetitor.get(key);
    if (!q) {
      q = [];
      this.byCompetitor.set(key, q);
      this.rrOrder.push(key);
    }
    q.push(item);
    return item;
  }

  /**
   * Dequeue next ready job with fair round-robin across competitors.
   */
  dequeueReady(now: number = Date.now()): QueuedFetchJob | null {
    if (this.rrOrder.length === 0) return null;

    const start = this.rrIndex % this.rrOrder.length;
    for (let i = 0; i < this.rrOrder.length; i++) {
      const idx = (start + i) % this.rrOrder.length;
      const key = this.rrOrder[idx]!;
      const q = this.byCompetitor.get(key);
      if (!q || q.length === 0) continue;

      const readyIdx = q.findIndex((j) => j.notBeforeMs <= now);
      if (readyIdx < 0) continue;

      const [item] = q.splice(readyIdx, 1);
      if (q.length === 0) {
        this.byCompetitor.delete(key);
        this.rrOrder.splice(idx, 1);
        this.rrIndex = this.rrOrder.length === 0 ? 0 : idx % this.rrOrder.length;
      } else {
        this.rrIndex = (idx + 1) % this.rrOrder.length;
      }
      return item ?? null;
    }
    return null;
  }

  peekAll(): QueuedFetchJob[] {
    return [...this.byCompetitor.values()].flat();
  }

  clear(): void {
    this.byCompetitor.clear();
    this.rrOrder = [];
    this.rrIndex = 0;
  }
}

export interface PlannedBatch {
  competitor: string;
  cityId: string;
  warehouseOrStoreId: string | null;
  cadence: Cadence;
  jobs: FetchJob[];
  catalogHints: SkuHint[];
}
