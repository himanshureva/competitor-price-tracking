import { gtinsEqual, normalizeGtin } from "../normalize/gtin.js";
import type {
  CanonicalListing,
  MatchCandidate,
  MatchingConfig,
  Product,
} from "../types.js";
import { DEFAULT_MATCHING_CONFIG } from "../types.js";

/**
 * Layer 1: exact barcode/GTIN match against catalog products that have a GTIN.
 */
export function matchByGtin(
  listing: CanonicalListing,
  catalog: readonly Product[],
  config: MatchingConfig = DEFAULT_MATCHING_CONFIG,
): MatchCandidate[] {
  const listingGtin = normalizeGtin(listing.gtin);
  if (!listingGtin) return [];

  const hits: MatchCandidate[] = [];
  for (const product of catalog) {
    if (product.isActive === false) continue;
    if (!gtinsEqual(listing.gtin, product.gtin)) continue;
    hits.push({
      productId: product.productId,
      score: config.gtinConfidence,
      method: "gtin",
      reasons: [`gtin exact: ${listingGtin}`],
    });
  }
  return hits;
}
