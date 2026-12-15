import { describe, expect, it } from "vitest";
import { TokenBucket } from "../src/token-bucket.js";

describe("TokenBucket", () => {
  it("allows bursts up to capacity then blocks", async () => {
    let now = 1_000_000;
    const bucket = new TokenBucket({
      capacity: 2,
      refillPerSecond: 10,
      now: () => now,
    });

    expect(bucket.tryTake()).toBe(true);
    expect(bucket.tryTake()).toBe(true);
    expect(bucket.tryTake()).toBe(false);

    now += 200; // 2 tokens refilled at 10/s
    expect(bucket.tryTake()).toBe(true);
  });

  it("take() waits until refill", async () => {
    let now = 0;
    const sleeps: number[] = [];
    const bucket = new TokenBucket({
      capacity: 1,
      refillPerSecond: 2,
      now: () => now,
    });
    expect(bucket.tryTake()).toBe(true);

    const p = bucket.take(1, async (ms) => {
      sleeps.push(ms);
      now += ms;
    });
    await p;
    expect(sleeps.length).toBeGreaterThan(0);
    expect(bucket.available).toBeLessThan(1);
  });
});
