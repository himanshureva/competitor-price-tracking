import { describe, expect, it } from "vitest";
import { FetchHttpError } from "../src/errors.js";
import { InMemoryMetrics } from "../src/metrics.js";
import { FairJobQueue } from "../src/queue.js";
import { defaultPilotSchedule } from "../src/schedule-config.js";
import { Scheduler } from "../src/scheduler.js";
import { StubCompetitorAdapter } from "../src/stubs.js";
import { FetchWorker, planAndEnqueue } from "../src/worker.js";

function fastSchedule() {
  const base = defaultPilotSchedule();
  for (const c of Object.values(base.competitors)) {
    c.minDelayMs = 0;
    c.jitterMs = { min: 0, max: 0 };
    c.tokenBucket = { capacity: 100, refillPerSecond: 100 };
    c.retry = {
      maxAttempts: 3,
      baseDelayMs: 1,
      maxDelayMs: 5,
      retryOnStatuses: [429, 403],
    };
    c.circuitBreaker = {
      failureThreshold: 2,
      cooldownMs: 10_000,
      successThreshold: 1,
    };
    c.maxConcurrent = 1;
  }
  return base;
}

describe("FetchWorker + Scheduler", () => {
  it("pins city/warehouse and records success metrics", async () => {
    const schedule = fastSchedule();
    schedule.warehouseOrStoreId = "blr-wh-1";
    const now = () => 1_000;
    const metrics = new InMemoryMetrics({ now });
    const queue = new FairJobQueue();
    const observations: unknown[] = [];

    const blinkit = new StubCompetitorAdapter({ id: "blinkit" });
    const adapters = { blinkit };

    planAndEnqueue({
      schedule,
      adapters,
      queue,
      cadence: "priority",
      now,
      random: () => 0,
    });

    const worker = new FetchWorker({
      schedule,
      adapters,
      metrics,
      queue,
      sleep: async () => {},
      now,
      random: () => 0,
      observationHandler: {
        onObservation(input) {
          observations.push(input);
        },
      },
    });

    const results = await worker.drain();
    expect(results).toHaveLength(1);
    expect(results[0]!.outcome).toBe("success");
    expect(results[0]!.cityId).toBe("bangalore");
    expect(results[0]!.warehouseOrStoreId).toBe("blr-wh-1");
    expect(observations).toHaveLength(1);

    const snap = metrics.snapshot();
    expect(snap.totals.success).toBe(1);
    expect(snap.byCompetitorCity[0]!.lastFetchAgeMs).toBe(0);
  });

  it("retries 429 then trips circuit breaker", async () => {
    const schedule = fastSchedule();
    let calls = 0;
    const blinkit = new StubCompetitorAdapter({
      id: "blinkit",
      fetchImpl: async () => {
        calls += 1;
        throw new FetchHttpError(429, "rate limited");
      },
    });
    const metrics = new InMemoryMetrics();
    const queue = new FairJobQueue();
    const sleeps: number[] = [];

    planAndEnqueue({
      schedule,
      adapters: { blinkit },
      queue,
      cadence: "priority",
      now: () => 0,
      random: () => 0,
    });
    planAndEnqueue({
      schedule,
      adapters: { blinkit },
      queue,
      cadence: "priority",
      now: () => 0,
      random: () => 0,
    });

    const worker = new FetchWorker({
      schedule,
      adapters: { blinkit },
      metrics,
      queue,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      now: () => 0,
      random: () => 0,
    });

    const first = await worker.drain({ maxJobs: 1 });
    expect(first[0]!.outcome).toBe("failure");
    expect(calls).toBe(3); // maxAttempts

    const second = await worker.drain({ maxJobs: 1 });
    // second failure opens circuit (threshold 2)
    expect(second[0]!.outcome).toBe("failure");

    planAndEnqueue({
      schedule,
      adapters: { blinkit },
      queue,
      cadence: "priority",
      now: () => 0,
      random: () => 0,
    });
    const third = await worker.drain({ maxJobs: 1 });
    expect(third[0]!.outcome).toBe("circuit_open");
    expect(metrics.snapshot().totals.circuitOpen).toBe(1);
  });

  it("skips idempotent duplicate content across ticks", async () => {
    const schedule = fastSchedule();
    schedule.heartbeatUnchangedObservationHours = 24;
    const metrics = new InMemoryMetrics();
    const blinkit = new StubCompetitorAdapter({
      id: "blinkit",
      body: { listings: [{ external_listing_id: "x", title: "T", selling_price: 1 }] },
    });

    const scheduler = new Scheduler({
      schedule,
      adapters: { blinkit },
      metrics,
      sleep: async () => {},
      now: () => 5_000,
      random: () => 0,
    });

    scheduler.enqueueNow({ competitors: ["blinkit"] });
    const t1 = await scheduler.tick();
    expect(t1.processed[0]!.outcome).toBe("success");

    scheduler.enqueueNow({ competitors: ["blinkit"] });
    const t2 = await scheduler.tick();
    expect(t2.processed[0]!.outcome).toBe("skipped_idempotent");
    expect(metrics.snapshot().totals.skippedIdempotent).toBe(1);
  });

  it("fair queue round-robins competitors", () => {
    const q = new FairJobQueue();
    const mk = (competitor: string, jobId: string) =>
      q.enqueue(
        {
          jobId,
          competitor,
          strategy: "manual_upload",
          cityId: "bangalore",
          params: {},
          createdAt: new Date().toISOString(),
        },
        { cadence: "priority", notBeforeMs: 0, now: 0 },
      );

    mk("blinkit", "b1");
    mk("blinkit", "b2");
    mk("instamart", "i1");

    expect(q.dequeueReady(0)!.job.competitor).toBe("blinkit");
    expect(q.dequeueReady(0)!.job.competitor).toBe("instamart");
    expect(q.dequeueReady(0)!.job.competitor).toBe("blinkit");
  });
});
