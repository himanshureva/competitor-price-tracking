import { describe, expect, it } from "vitest";
import {
  computePriceDiff,
  evaluateRule,
  evaluateRules,
  passesConfidence,
} from "../src/evaluate.js";
import type { AlertCandidate, AlertRuleLike } from "../src/types.js";

const baseCandidate: AlertCandidate = {
  product_id: "p1",
  listing_id: "l1",
  sku: "SKU-1",
  product_name: "Amul Milk 500ml",
  city_id: "blr",
  competitor: "blinkit",
  own_price: 50,
  competitor_price: 40,
  match_confidence: 0.95,
  match_locked: false,
};

const baseRule: AlertRuleLike = {
  rule_id: "r1",
  name: "₹5 or 5%",
  min_abs_inr: 5,
  min_pct: 5,
  min_match_confidence: 0.85,
  direction: "competitor_cheaper",
  channels: ["slack"],
  is_active: true,
};

describe("computePriceDiff", () => {
  it("computes absolute and percent when competitor is cheaper", () => {
    const d = computePriceDiff(100, 90);
    expect(d.signed_abs).toBe(10);
    expect(d.abs_diff).toBe(10);
    expect(d.pct_diff).toBe(10);
  });

  it("handles equal prices", () => {
    const d = computePriceDiff(40, 40);
    expect(d.abs_diff).toBe(0);
    expect(d.pct_diff).toBe(0);
  });
});

describe("passesConfidence", () => {
  it("rejects low confidence unless locked", () => {
    expect(
      passesConfidence({ ...baseCandidate, match_confidence: 0.5 }, baseRule),
    ).toBe(false);
    expect(
      passesConfidence(
        { ...baseCandidate, match_confidence: 0.5, match_locked: true },
        baseRule,
      ),
    ).toBe(true);
  });
});

describe("evaluateRule", () => {
  it("fires when ₹ threshold is met", () => {
    const hit = evaluateRule(baseCandidate, {
      ...baseRule,
      min_abs_inr: 5,
      min_pct: null,
    });
    expect(hit).not.toBeNull();
    expect(hit!.diff.abs_diff).toBe(10);
    expect(hit!.reason).toContain("₹10.00");
  });

  it("fires when % threshold is met", () => {
    const hit = evaluateRule(
      { ...baseCandidate, own_price: 100, competitor_price: 94 },
      { ...baseRule, min_abs_inr: null, min_pct: 5 },
    );
    expect(hit).not.toBeNull();
    expect(Math.abs(hit!.diff.pct_diff)).toBe(6);
  });

  it("does not fire when below both thresholds", () => {
    const hit = evaluateRule(
      { ...baseCandidate, own_price: 100, competitor_price: 98 },
      { ...baseRule, min_abs_inr: 5, min_pct: 5 },
    );
    expect(hit).toBeNull();
  });

  it("respects direction competitor_dearer", () => {
    const dearer = evaluateRule(
      { ...baseCandidate, own_price: 40, competitor_price: 50 },
      { ...baseRule, direction: "competitor_dearer", min_abs_inr: 5, min_pct: null },
    );
    expect(dearer).not.toBeNull();

    const cheaper = evaluateRule(baseCandidate, {
      ...baseRule,
      direction: "competitor_dearer",
      min_abs_inr: 5,
      min_pct: null,
    });
    expect(cheaper).toBeNull();
  });

  it("filters by city and competitor scope", () => {
    expect(
      evaluateRule(baseCandidate, { ...baseRule, city_id: "del" }),
    ).toBeNull();
    expect(
      evaluateRule(baseCandidate, { ...baseRule, competitor: "instamart" }),
    ).toBeNull();
  });

  it("OR semantics: either threshold is enough", () => {
    // abs below 20, pct above 5
    const hit = evaluateRule(
      { ...baseCandidate, own_price: 100, competitor_price: 90 },
      { ...baseRule, min_abs_inr: 20, min_pct: 5 },
    );
    expect(hit).not.toBeNull();
  });
});

describe("evaluateRules", () => {
  it("returns all matching rules", () => {
    const hits = evaluateRules(baseCandidate, [
      baseRule,
      { ...baseRule, rule_id: "r2", min_abs_inr: 100, min_pct: null },
    ]);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.rule.rule_id).toBe("r1");
  });
});
