import { describe, expect, it } from "vitest";
import { CircuitBreaker } from "../src/circuit-breaker.js";

describe("CircuitBreaker", () => {
  it("opens after failureThreshold and recovers after cooldown + successes", () => {
    let now = 0;
    const cb = new CircuitBreaker({
      failureThreshold: 3,
      cooldownMs: 1_000,
      successThreshold: 2,
      now: () => now,
    });

    cb.recordFailure();
    cb.recordFailure();
    expect(cb.allow()).toBe(true);
    cb.recordFailure();
    expect(cb.allow()).toBe(false);
    expect(cb.snapshot().state).toBe("open");

    now += 1_000;
    expect(cb.allow()).toBe(true);
    expect(cb.snapshot().state).toBe("half_open");

    cb.recordSuccess();
    expect(cb.snapshot().state).toBe("half_open");
    cb.recordSuccess();
    expect(cb.snapshot().state).toBe("closed");
  });

  it("re-opens on failure while half-open", () => {
    let now = 0;
    const cb = new CircuitBreaker({
      failureThreshold: 1,
      cooldownMs: 100,
      successThreshold: 1,
      now: () => now,
    });
    cb.recordFailure();
    now += 100;
    expect(cb.snapshot().state).toBe("half_open");
    cb.recordFailure();
    expect(cb.snapshot().state).toBe("open");
  });
});
