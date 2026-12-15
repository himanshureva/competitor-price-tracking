const STOP = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "of",
  "with",
  "for",
  "in",
  "to",
]);

/** Tokens that imply a distinct product line and should agree when both sides have them. */
const SIGNIFICANT_VARIANT_HINTS = [
  "diet",
  "sugarfree",
  "sugar-free",
  "zero",
  "light",
  "lite",
  "organic",
  "probiotic",
  "fullcream",
  "toned",
  "doubletoned",
  "skimmed",
  "shampoo",
  "conditioner",
  "soap",
  "bodywash",
  "facewash",
];

/**
 * Extract comparable variant tokens (flavor, fat %, diet, pack-of-N).
 */
export function variantTokens(variant: string | null | undefined): Set<string> {
  const tokens = new Set<string>();
  if (!variant) return tokens;

  let s = variant.normalize("NFKC").toLowerCase().trim();
  s = s.replace(/sugar\s*free/g, "sugarfree");
  s = s.replace(/full\s*cream/g, "fullcream");
  s = s.replace(/double\s*toned/g, "doubletoned");
  s = s.replace(/body\s*wash/g, "bodywash");
  s = s.replace(/face\s*wash/g, "facewash");
  s = s.replace(/pack\s*of\s*(\d+)/g, "packof$1");
  s = s.replace(/(\d+)\s*%/g, "$1pct");
  s = s.replace(/[^a-z0-9\s-]/g, " ");
  s = s.replace(/\s+/g, " ").trim();

  for (const part of s.split(" ")) {
    if (!part || STOP.has(part)) continue;
    tokens.add(part);
  }
  return tokens;
}

/**
 * When both sides carry variant signal, require agreement on overlapping significant tokens.
 * Missing variant on one side is treated as compatible (do not block rules match).
 */
export function variantsCompatible(
  a: string | null | undefined,
  b: string | null | undefined,
): { ok: boolean; reason?: string } {
  const ta = variantTokens(a);
  const tb = variantTokens(b);

  if (ta.size === 0 && tb.size === 0) {
    return { ok: true };
  }

  // Blocklist-style: conflicting product-form tokens (shampoo vs conditioner)
  const forms = ["shampoo", "conditioner", "soap", "bodywash", "facewash"];
  const formA = forms.find((f) => ta.has(f));
  const formB = forms.find((f) => tb.has(f));
  if (formA && formB && formA !== formB) {
    return {
      ok: false,
      reason: `variant form conflict: ${formA} vs ${formB}`,
    };
  }

  const isSignificant = (t: string) =>
    SIGNIFICANT_VARIANT_HINTS.some((h) => t === h || t.includes(h) || h.includes(t));

  const significantA = [...ta].filter(isSignificant);
  const significantB = [...tb].filter(isSignificant);

  // If either side carries significant hints, require overlap (avoids diet→regular).
  if (significantA.length > 0 || significantB.length > 0) {
    if (significantA.length === 0 || significantB.length === 0) {
      return {
        ok: false,
        reason: `variant significance missing on one side (${significantA.join(",") || "∅"} vs ${significantB.join(",") || "∅"})`,
      };
    }
    const setB = new Set(significantB);
    const overlap = significantA.filter((t) => setB.has(t));
    if (overlap.length === 0) {
      return {
        ok: false,
        reason: `variant tokens disagree (${significantA.join(",")} vs ${significantB.join(",")})`,
      };
    }
  }

  // Pack-of-N must agree when both specify
  const packA = [...ta].find((t) => t.startsWith("packof"));
  const packB = [...tb].find((t) => t.startsWith("packof"));
  if (packA && packB && packA !== packB) {
    return { ok: false, reason: `pack count conflict: ${packA} vs ${packB}` };
  }

  // Fat % must agree when both specify
  const fatA = [...ta].find((t) => t.endsWith("pct"));
  const fatB = [...tb].find((t) => t.endsWith("pct"));
  if (fatA && fatB && fatA !== fatB) {
    return { ok: false, reason: `fat/pct conflict: ${fatA} vs ${fatB}` };
  }

  // Non-significant tokens only on one side remain compatible
  return { ok: true };
}
