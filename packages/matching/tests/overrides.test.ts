import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyOverride,
  canAutoRematch,
  linkMatch,
  lockMatch,
  makeListingKey,
  markNoEquivalent,
  unlinkMatch,
  unlockMatch,
} from "../src/overrides.js";

describe("manual override helpers", () => {
  const key = makeListingKey("blinkit", "ext-1", "blr");

  it("builds stable listing keys", () => {
    assert.equal(key, "blinkit::ext-1::blr");
    assert.equal(makeListingKey("zepto", "z1"), "zepto::z1::*");
  });

  it("links with confidence 1 and locks by default", () => {
    const { binding, event } = linkMatch(null, key, "p-1", {
      actor: "ops@amzed",
      at: new Date("2026-01-15T10:00:00Z"),
    });
    assert.equal(binding.productId, "p-1");
    assert.equal(binding.matchMethod, "manual");
    assert.equal(binding.matchConfidence, 1);
    assert.equal(binding.matchLocked, true);
    assert.equal(event.action, "link");
    assert.equal(event.actor, "ops@amzed");
  });

  it("rejects unlink while locked", () => {
    const linked = linkMatch(null, key, "p-1").binding;
    assert.throws(() => unlinkMatch(linked, key), /locked/);
  });

  it("unlock then unlink clears binding", () => {
    const linked = linkMatch(null, key, "p-1").binding;
    const unlocked = unlockMatch(linked, key).binding;
    const { binding } = unlinkMatch(unlocked, key, { actor: "ops" });
    assert.equal(binding.productId, null);
    assert.equal(binding.matchMethod, null);
    assert.equal(binding.matchLocked, false);
  });

  it("lock requires an existing product link", () => {
    assert.throws(() => lockMatch(null, key), /link first/);
  });

  it("mark_no_equivalent locks without product", () => {
    const { binding } = markNoEquivalent(null, key, { actor: "ops" });
    assert.equal(binding.productId, null);
    assert.equal(binding.noEquivalent, true);
    assert.equal(binding.matchLocked, true);
    assert.equal(canAutoRematch(binding), false);
  });

  it("applyOverride is exhaustive for actions", () => {
    const linked = applyOverride(null, {
      listingKey: key,
      action: "link",
      productId: "p-2",
      lock: false,
    }).binding;
    assert.equal(linked.matchLocked, false);
    const locked = applyOverride(linked, {
      listingKey: key,
      action: "lock",
    }).binding;
    assert.equal(locked.matchLocked, true);
  });

  it("canAutoRematch allows empty bindings", () => {
    assert.equal(canAutoRematch(null), true);
  });
});
