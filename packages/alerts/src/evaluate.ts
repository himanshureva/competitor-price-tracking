import type { AlertCandidate, AlertMatch, AlertRuleLike, PriceDiff } from "./types.js";

export function computePriceDiff(
  ownPrice: number,
  competitorPrice: number,
): PriceDiff {
  const signed_abs = round2(ownPrice - competitorPrice);
  const abs_diff = Math.abs(signed_abs);
  const pct_diff =
    ownPrice === 0 ? 0 : round4((signed_abs / ownPrice) * 100);
  return { abs_diff, pct_diff, signed_abs };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function num(v: number | string | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Returns true when the candidate clears the rule's confidence floor
 * (or is manually locked).
 */
export function passesConfidence(
  candidate: AlertCandidate,
  rule: AlertRuleLike,
): boolean {
  if (candidate.match_locked) return true;
  const floor = num(rule.min_match_confidence) ?? 0.85;
  if (candidate.match_confidence == null) return false;
  return candidate.match_confidence >= floor;
}

export function matchesScope(
  candidate: AlertCandidate,
  rule: AlertRuleLike,
): boolean {
  if (rule.is_active === false) return false;
  if (rule.city_id && rule.city_id !== candidate.city_id) return false;
  if (rule.competitor && rule.competitor !== candidate.competitor) return false;
  return true;
}

/**
 * Evaluate whether a price pair fires a single rule (₹ and/or % thresholds).
 */
export function evaluateRule(
  candidate: AlertCandidate,
  rule: AlertRuleLike,
): AlertMatch | null {
  if (!matchesScope(candidate, rule)) return null;
  if (!passesConfidence(candidate, rule)) return null;

  const diff = computePriceDiff(candidate.own_price, candidate.competitor_price);
  const direction = rule.direction ?? "competitor_cheaper";

  const competitorCheaper = diff.signed_abs > 0;
  const competitorDearer = diff.signed_abs < 0;

  if (direction === "competitor_cheaper" && !competitorCheaper) return null;
  if (direction === "competitor_dearer" && !competitorDearer) return null;
  if (direction === "either" && diff.abs_diff === 0) return null;

  const minAbs = num(rule.min_abs_inr);
  const minPct = num(rule.min_pct);

  if (minAbs == null && minPct == null) return null;

  const absOk = minAbs != null && diff.abs_diff >= minAbs;
  const pctOk = minPct != null && Math.abs(diff.pct_diff) >= minPct;

  // Fire if either configured threshold is met (OR semantics).
  if (!absOk && !pctOk) return null;

  const parts: string[] = [];
  if (absOk) parts.push(`₹${diff.abs_diff.toFixed(2)} ≥ ₹${minAbs}`);
  if (pctOk) parts.push(`${Math.abs(diff.pct_diff).toFixed(2)}% ≥ ${minPct}%`);

  return {
    candidate,
    rule,
    diff,
    reason: parts.join(" or "),
    channels: rule.channels?.length ? rule.channels : ["slack", "email"],
  };
}

export function evaluateRules(
  candidate: AlertCandidate,
  rules: AlertRuleLike[],
): AlertMatch[] {
  const matches: AlertMatch[] = [];
  for (const rule of rules) {
    const hit = evaluateRule(candidate, rule);
    if (hit) matches.push(hit);
  }
  return matches;
}
