import { normalizeBrand } from "./brand.js";

const TITLE_STOP = new Set([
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
  "by",
  "fresh",
  "new",
  "pack",
]);

/**
 * Tokenize a product title for fuzzy compare; strips brand tokens when provided.
 */
export function titleTokens(
  title: string | null | undefined,
  brand?: string | null,
): string[] {
  if (!title) return [];
  let s = title.normalize("NFKC").toLowerCase();
  s = s.replace(/[^a-z0-9\s]/g, " ");
  s = s.replace(/\s+/g, " ").trim();

  const brandParts = new Set(
    normalizeBrand(brand)
      .split(" ")
      .filter(Boolean),
  );

  const out: string[] = [];
  for (const part of s.split(" ")) {
    if (!part || TITLE_STOP.has(part)) continue;
    if (brandParts.has(part)) continue;
    // Drop pure size tokens like 500g / 1l already covered by size layer
    if (/^\d+(g|kg|ml|l|pcs?)$/.test(part)) continue;
    out.push(part);
  }
  return out;
}

/** Dice coefficient on character bigrams (0–1). */
export function diceCoefficient(a: string, b: string): number {
  const x = a.toLowerCase().replace(/\s+/g, "");
  const y = b.toLowerCase().replace(/\s+/g, "");
  if (!x.length || !y.length) return 0;
  if (x === y) return 1;

  const bigrams = (s: string): Map<string, number> => {
    const m = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) {
      const bg = s.slice(i, i + 2);
      m.set(bg, (m.get(bg) ?? 0) + 1);
    }
    return m;
  };

  const A = bigrams(x);
  const B = bigrams(y);
  let overlap = 0;
  for (const [bg, count] of A) {
    const c = B.get(bg);
    if (c) overlap += Math.min(count, c);
  }
  return (2 * overlap) / (x.length - 1 + (y.length - 1));
}

/** Jaccard similarity on token sets (0–1). */
export function tokenJaccard(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 0;
  const sa = new Set(a);
  const sb = new Set(b);
  let inter = 0;
  for (const t of sa) {
    if (sb.has(t)) inter++;
  }
  const union = sa.size + sb.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Combined title similarity: 0.55 * token Jaccard + 0.45 * Dice on joined tokens.
 */
export function titleSimilarity(
  titleA: string,
  titleB: string,
  brandA?: string | null,
  brandB?: string | null,
): number {
  const ta = titleTokens(titleA, brandA);
  const tb = titleTokens(titleB, brandB);
  const j = tokenJaccard(ta, tb);
  const d = diceCoefficient(ta.join(" "), tb.join(" "));
  if (ta.length === 0 && tb.length === 0) {
    return diceCoefficient(titleA, titleB);
  }
  return 0.55 * j + 0.45 * d;
}
