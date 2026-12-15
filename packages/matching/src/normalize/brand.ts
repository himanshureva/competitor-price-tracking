const LEGAL_SUFFIXES = [
  "private limited",
  "pvt ltd",
  "pvt. ltd.",
  "pvt.ltd.",
  "ltd.",
  "ltd",
  "limited",
  "inc.",
  "inc",
  "llc",
  "llp",
  "co.",
  "company",
];

/**
 * Casefold and strip common legal / corporate suffixes so brand compare is stable.
 */
export function normalizeBrand(brand: string | null | undefined): string {
  if (!brand) return "";
  let s = brand.normalize("NFKD").toLowerCase().trim();
  // Drop diacritics (Nestlé → nestle)
  s = s.replace(/\p{M}/gu, "");
  s = s.replace(/[’']/g, "'");
  s = s.replace(/&/g, " and ");
  s = s.replace(/[^a-z0-9\s']/g, " ");
  s = s.replace(/\s+/g, " ").trim();

  let changed = true;
  while (changed && s.length > 0) {
    changed = false;
    for (const suffix of LEGAL_SUFFIXES) {
      if (s === suffix) {
        s = "";
        changed = true;
        break;
      }
      if (s.endsWith(` ${suffix}`)) {
        s = s.slice(0, -(suffix.length + 1)).trim();
        changed = true;
        break;
      }
    }
  }

  return s;
}

export function brandsEqual(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const na = normalizeBrand(a);
  const nb = normalizeBrand(b);
  return na.length > 0 && na === nb;
}
