import type { NormalizedSize, SizeUnit } from "../types.js";

const UNIT_ALIASES: Record<string, { unit: SizeUnit; factor: number }> = {
  g: { unit: "g", factor: 1 },
  gram: { unit: "g", factor: 1 },
  grams: { unit: "g", factor: 1 },
  gm: { unit: "g", factor: 1 },
  kg: { unit: "g", factor: 1000 },
  kilogram: { unit: "g", factor: 1000 },
  kilograms: { unit: "g", factor: 1000 },
  ml: { unit: "ml", factor: 1 },
  millilitre: { unit: "ml", factor: 1 },
  millilitres: { unit: "ml", factor: 1 },
  milliliter: { unit: "ml", factor: 1 },
  milliliters: { unit: "ml", factor: 1 },
  l: { unit: "ml", factor: 1000 },
  lt: { unit: "ml", factor: 1000 },
  litre: { unit: "ml", factor: 1000 },
  litres: { unit: "ml", factor: 1000 },
  liter: { unit: "ml", factor: 1000 },
  liters: { unit: "ml", factor: 1000 },
  pcs: { unit: "pcs", factor: 1 },
  pc: { unit: "pcs", factor: 1 },
  piece: { unit: "pcs", factor: 1 },
  pieces: { unit: "pcs", factor: 1 },
  unit: { unit: "pcs", factor: 1 },
  units: { unit: "pcs", factor: 1 },
  pack: { unit: "pcs", factor: 1 },
  packs: { unit: "pcs", factor: 1 },
};

/**
 * Normalize size_value + size_unit into base SI-ish units (g, ml, pcs).
 * Returns null when value/unit cannot be interpreted.
 */
export function normalizeSize(
  value: number | null | undefined,
  unit: string | null | undefined,
): NormalizedSize | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  if (!unit) return null;

  const key = unit
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/\./g, "")
    .replace(/\s+/g, "");

  const alias = UNIT_ALIASES[key];
  if (!alias) return null;

  return {
    value: value * alias.factor,
    unit: alias.unit,
  };
}

/** Parse free-text sizes like "500 g", "1L", "6x200ml" (uses first quantity as pack size). */
export function parseSizeFromText(text: string | null | undefined): NormalizedSize | null {
  if (!text) return null;
  const t = text.normalize("NFKC").toLowerCase();

  // NxM unit → total = N * M in that unit
  const pack = t.match(
    /(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|gm|grams?|ml|l|lt|litres?|liters?|pcs?|pieces?)/i,
  );
  if (pack) {
    const n = Number(pack[1]);
    const m = Number(pack[2]);
    const unit = pack[3]!;
    return normalizeSize(n * m, unit);
  }

  const simple = t.match(
    /(\d+(?:\.\d+)?)\s*(kg|g|gm|grams?|ml|l|lt|litres?|liters?|pcs?|pieces?)\b/i,
  );
  if (simple) {
    return normalizeSize(Number(simple[1]), simple[2]!);
  }

  return null;
}

export function sizesEqual(
  a: NormalizedSize | null,
  b: NormalizedSize | null,
  relativeTolerance = 0.001,
): boolean {
  if (!a || !b) return false;
  if (a.unit !== b.unit) return false;
  const denom = Math.max(a.value, b.value, 1);
  return Math.abs(a.value - b.value) / denom <= relativeTolerance;
}

export function resolveProductSize(product: {
  sizeValue?: number | null;
  sizeUnit?: string | null;
  name?: string;
}): NormalizedSize | null {
  const fromFields = normalizeSize(product.sizeValue, product.sizeUnit);
  if (fromFields) return fromFields;
  return parseSizeFromText(product.name);
}

export function resolveListingSize(listing: {
  sizeValue?: number | null;
  sizeUnit?: string | null;
  title?: string;
}): NormalizedSize | null {
  const fromFields = normalizeSize(listing.sizeValue, listing.sizeUnit);
  if (fromFields) return fromFields;
  return parseSizeFromText(listing.title);
}
