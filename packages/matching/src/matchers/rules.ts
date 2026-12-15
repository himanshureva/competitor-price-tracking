import { brandsEqual, normalizeBrand } from "../normalize/brand.js";
import {
  resolveListingSize,
  resolveProductSize,
  sizesEqual,
} from "../normalize/size.js";
import { variantsCompatible } from "../normalize/variant.js";
import type {
  CanonicalListing,
  MatchCandidate,
  MatchingConfig,
  Product,
} from "../types.js";
import { DEFAULT_MATCHING_CONFIG } from "../types.js";

/**
 * Layer 2: brand + normalized size + variant agreement.
 * Auto-link confidence typically 0.85–0.95.
 */
export function matchByRules(
  listing: CanonicalListing,
  catalog: readonly Product[],
  config: MatchingConfig = DEFAULT_MATCHING_CONFIG,
): MatchCandidate[] {
  const listingBrand = normalizeBrand(listing.brand);
  if (!listingBrand) return [];

  const listingSize = resolveListingSize(listing);
  if (!listingSize) return [];

  const hits: MatchCandidate[] = [];

  for (const product of catalog) {
    if (product.isActive === false) continue;
    if (!brandsEqual(listing.brand, product.brand)) continue;

    const productSize = resolveProductSize(product);
    if (!sizesEqual(listingSize, productSize)) continue;

    const variantCheck = variantsCompatible(listing.variant, product.variant);
    if (!variantCheck.ok) continue;

    const reasons = [
      `brand=${listingBrand}`,
      `size=${listingSize.value}${listingSize.unit}`,
    ];
    if (listing.variant || product.variant) {
      reasons.push("variant compatible");
    }

    hits.push({
      productId: product.productId,
      score: config.rulesConfidence,
      method: "rules",
      reasons,
    });
  }

  return hits;
}
