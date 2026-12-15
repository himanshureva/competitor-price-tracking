import type { SizeUnit } from "../types.js";

export interface ParsedSize {
  sizeValue: number | null;
  sizeUnit: SizeUnit | null;
  /** Remaining text after size tokens removed (useful for variant). */
  remainder: string;
}

const UNIT_ALIASES: Record<string, SizeUnit> = {
  g: "g",
  gm: "g",
  gms: "g",
  gram: "g",
  grams: "g",
  kg: "kg",
  kgs: "kg",
  kilogram: "kg",
  kilograms: "kg",
  ml: "ml",
  millilitre: "ml",
  millilitres: "ml",
  milliliter: "ml",
  milliliters: "ml",
  l: "l",
  lt: "l",
  ltr: "l",
  litre: "l",
  litres: "l",
  liter: "l",
  liters: "l",
  pcs: "pcs",
  pc: "pcs",
  piece: "pcs",
  pieces: "pcs",
  unit: "pcs",
  units: "pcs",
};

/** Pack patterns: 6x200ml, 6 x 200 ml, pack of 6 */
const MULTIPACK_RE =
  /(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(g|gm|gms|grams?|kg|kgs|ml|l|lt|ltr|litres?|liters?|pcs?|pieces?)?\b/i;
const PACK_OF_RE = /\bpack\s+of\s+(\d+)\b/i;
const SIMPLE_SIZE_RE =
  /(\d+(?:\.\d+)?)\s*(g|gm|gms|grams?|kg|kgs|ml|l|lt|ltr|litres?|liters?|pcs?|pieces?)\b/i;

/**
 * Parse pack/size strings such as `500 g`, `1 L`, `6x200ml`, `1kg`.
 * Multipacks return total quantity in the base unit of the component
 * (e.g. 6x200ml → 1200 ml) and leave pack count in remainder when useful.
 */
export function parseSize(input: string | null | undefined): ParsedSize {
  if (!input || !input.trim()) {
    return { sizeValue: null, sizeUnit: null, remainder: "" };
  }

  const text = input.trim();

  const multi = text.match(MULTIPACK_RE);
  if (multi) {
    const count = Number(multi[1]);
    const each = Number(multi[2]);
    const unitRaw = (multi[3] ?? "pcs").toLowerCase();
    const unit = UNIT_ALIASES[unitRaw] ?? "unknown";
    const total = count * each;
    const remainder = text.replace(multi[0], " ").replace(/\s+/g, " ").trim();
    return { sizeValue: total, sizeUnit: unit, remainder };
  }

  const simple = text.match(SIMPLE_SIZE_RE);
  if (simple) {
    const value = Number(simple[1]);
    const unit = UNIT_ALIASES[simple[2]!.toLowerCase()] ?? "unknown";
    const remainder = text.replace(simple[0], " ").replace(/\s+/g, " ").trim();
    return { sizeValue: value, sizeUnit: unit, remainder };
  }

  const packOf = text.match(PACK_OF_RE);
  if (packOf) {
    const remainder = text.replace(packOf[0], " ").replace(/\s+/g, " ").trim();
    return {
      sizeValue: Number(packOf[1]),
      sizeUnit: "pcs",
      remainder,
    };
  }

  return { sizeValue: null, sizeUnit: null, remainder: text };
}

/**
 * Convert to a comparable base unit for matching:
 * mass → grams, volume → millilitres, count → pcs.
 */
export function toBaseUnit(
  value: number | null,
  unit: SizeUnit | null,
): { value: number | null; unit: SizeUnit | null } {
  if (value == null || unit == null || unit === "unknown") {
    return { value, unit };
  }
  switch (unit) {
    case "kg":
      return { value: value * 1000, unit: "g" };
    case "l":
      return { value: value * 1000, unit: "ml" };
    case "g":
    case "ml":
    case "pcs":
      return { value, unit };
    default:
      return { value, unit };
  }
}

/** True when sizes are equal after base-unit conversion (epsilon for floats). */
export function sizesEqual(
  aValue: number | null,
  aUnit: SizeUnit | null,
  bValue: number | null,
  bUnit: SizeUnit | null,
  epsilon = 0.01,
): boolean {
  const a = toBaseUnit(aValue, aUnit);
  const b = toBaseUnit(bValue, bUnit);
  if (a.value == null || b.value == null || a.unit == null || b.unit == null) {
    return false;
  }
  if (a.unit !== b.unit) return false;
  return Math.abs(a.value - b.value) <= epsilon;
}
