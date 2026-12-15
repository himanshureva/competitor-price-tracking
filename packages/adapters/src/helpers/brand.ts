const LEGAL_SUFFIX_RE =
  /\b(pvt\.?\s*ltd\.?|private\s+limited|ltd\.?|limited|inc\.?|llc|llp|co\.?)\b/gi;

/** Casefold and strip common legal suffixes for loose brand compare. */
export function normalizeBrand(brand: string | null | undefined): string | null {
  if (!brand) return null;
  const cleaned = brand
    .replace(LEGAL_SUFFIX_RE, " ")
    .replace(/[^\p{L}\p{N}\s&'+.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return cleaned || null;
}
