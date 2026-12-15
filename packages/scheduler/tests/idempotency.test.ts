import { describe, expect, it } from "vitest";
import type { RawCompetitorPayload } from "../src/adapter-contract.js";
import {
  hashPayload,
  IdempotencyGuard,
  InMemoryIdempotencyStore,
  stableScopeJobKey,
} from "../src/idempotency.js";

function raw(overrides: Partial<RawCompetitorPayload> = {}): RawCompetitorPayload {
  return {
    competitor: "blinkit",
    strategy: "manual_upload",
    jobId: "job-1",
    cityId: "bangalore",
    warehouseOrStoreId: null,
    fetchedAt: "2026-12-15T00:00:00.000Z",
    body: { price: 100 },
    provenance: { source: "test" },
    ...overrides,
  };
}

describe("idempotency", () => {
  it("hashes body and prefers provenance.contentHash", () => {
    const a = hashPayload(raw());
    const b = hashPayload(raw({ body: { price: 101 } }));
    expect(a).not.toBe(b);
    expect(hashPayload(raw({ provenance: { source: "t", contentHash: "abc" } }))).toBe(
      "abc",
    );
  });

  it("marks duplicates and emits heartbeat after interval", () => {
    let now = 1_000_000;
    const guard = new IdempotencyGuard(
      new InMemoryIdempotencyStore(),
      1_000,
      () => now,
    );
    const key = stableScopeJobKey("blinkit", "bangalore", null, "priority");
    const first = guard.decide("job-a", raw(), key);
    expect(first.duplicate).toBe(false);

    const second = guard.decide("job-b", raw(), key);
    expect(second.duplicate).toBe(true);
    expect(second.emitHeartbeat).toBe(false);

    now += 1_001;
    const third = guard.decide("job-c", raw(), key);
    expect(third.duplicate).toBe(true);
    expect(third.emitHeartbeat).toBe(true);
  });
});
