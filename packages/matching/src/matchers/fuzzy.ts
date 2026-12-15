import { brandsEqual, normalizeBrand } from "../normalize/brand.js";
import { titleSimilarity } from "../normalize/title.js";
import { variantTokens } from "../normalize/variant.js";
import type {
  CanonicalListing,
  MatchCandidate,
  MatchingConfig,
  Product,
} from "../types.js";
import { DEFAULT_MATCHING_CONFIG } from "../types.js";

const FORM_TOKENS = ["shampoo", "conditioner", "soap", "bodywash", "facewash"] as const;

function formConflict(
  listing: CanonicalListing,
  product: Product,
): boolean {
  const listingText = `${listing.variant ?? ""} ${listing.title}`;
  const productText = `${product.variant ?? ""} ${product.name}`;
  const la = variantTokens(listingText);
  const lb = variantTokens(productText);
  const formA = FORM_TOKENS.find((f) => la.has(f));
  const formB = FORM_TOKENS.find((f) => lb.has(f));
  return Boolean(formA && formB && formA !== formB);
}

export interface FuzzyMatchOptions {
  /** Restrict to same brand when listing has a brand (default true) */
  requireBrand?: boolean;
  /** Restrict to same categoryId when both present (default true) */
  requireCategory?: boolean;
}

/**
 * Layer 3: fuzzy title within brand and/or category.
 * Returns candidates sorted by score descending (max ~20).
 */
export function matchByFuzzy(
  listing: CanonicalListing,
  catalog: readonly Product[],
  config: MatchingConfig = DEFAULT_MATCHING_CONFIG,
  options: FuzzyMatchOptions = {},
): MatchCandidate[] {
  const requireBrand = options.requireBrand ?? true;
  const requireCategory = options.requireCategory ?? true;
  const listingBrand = normalizeBrand(listing.brand);
  const hasListingBrand = listingBrand.length > 0;

  const hits: MatchCandidate[] = [];

  for (const product of catalog) {
    if (product.isActive === false) continue;

    if (requireBrand && hasListingBrand) {
      if (!brandsEqual(listing.brand, product.brand)) continue;
    }

    if (
      requireCategory &&
      listing.categoryId &&
      product.categoryId &&
      listing.categoryId !== product.categoryId
    ) {
      continue;
    }

    // Soft block: never propose shampoo↔conditioner style conflicts
    if (formConflict(listing, product)) continue;

    const score = titleSimilarity(
      listing.title,
      product.name,
      listing.brand,
      product.brand,
    );

    if (score < config.fuzzyReviewFloor) continue;

    hits.push({
      productId: product.productId,
      score: roundScore(score),
      method: "fuzzy",
      reasons: [`title similarity ${roundScore(score)}`],
    });
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, 20);
}

function roundScore(n: number): number {
  return Math.round(n * 1000) / 1000;
}
