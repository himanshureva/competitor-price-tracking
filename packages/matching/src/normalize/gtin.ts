/**
 * Normalize barcode/GTIN: keep digits only; strip leading zeros for compare
 * while preserving UPC-A ↔ EAN-13 (pad to 13 when both look like short codes).
 */
export function normalizeGtin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 14) return null;
  return digits.replace(/^0+/, "") || "0";
}

export function gtinsEqual(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const na = normalizeGtin(a);
  const nb = normalizeGtin(b);
  if (!na || !nb) return false;
  if (na === nb) return true;

  // UPC-A (12) often stored as EAN-13 with leading 0
  const pad = (g: string) => g.padStart(13, "0");
  return pad(na) === pad(nb);
}
