import { describe, expect, it } from "vitest";
import { FetchHttpError } from "../src/errors.js";
import { computeBackoffMs, withRetry } from "../src/retry.js";

describe("withRetry", () => {
  it("retries 429/403 then succeeds", async () => {
    let attempts = 0;
    const sleeps: number[] = [];
    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new FetchHttpError(429, "slow down", 50);
        return "ok";
      },
      {
        maxAttempts: 5,
        baseDelayMs: 10,
        maxDelayMs: 100,
        retryOnStatuses: [429, 403],
        sleep: async (ms) => {
          sleeps.push(ms);
        },
        random: () => 0,
      },
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
    expect(sleeps.length).toBe(2);
  });

  it("does not retry other statuses", async () => {
    await expect(
      withRetry(
        async () => {
          throw new FetchHttpError(500, "boom");
        },
        {
          maxAttempts: 5,
          baseDelayMs: 1,
          maxDelayMs: 10,
          retryOnStatuses: [429, 403],
          sleep: async () => {},
        },
      ),
    ).rejects.toMatchObject({ status: 500 });
  });

  it("computes exponential backoff", () => {
    expect(
      computeBackoffMs(1, { baseDelayMs: 100, maxDelayMs: 10_000, jitterRatio: 0 }, () => 0),
    ).toBe(100);
    expect(
      computeBackoffMs(3, { baseDelayMs: 100, maxDelayMs: 10_000, jitterRatio: 0 }, () => 0),
    ).toBe(400);
  });
});
