import { matchByFuzzy } from "./matchers/fuzzy.js";
import { matchByGtin } from "./matchers/gtin.js";
import { matchByRules } from "./matchers/rules.js";
import type {
  CanonicalListing,
  MatchCandidate,
  MatchingConfig,
  MatchResult,
  Product,
} from "./types.js";
import { DEFAULT_MATCHING_CONFIG } from "./types.js";

export interface MatchListingOptions {
  config?: MatchingConfig;
  /**
   * Optional pre-filter (e.g. city-scoped catalog). Defaults to full catalog.
   */
  catalogFilter?: (product: Product) => boolean;
}

/**
 * Matching ladder (§4): GTIN → brand+size+variant rules → fuzzy title.
 * Stops at first high-confidence auto-link; else queues for review.
 */
export function matchListing(
  listing: CanonicalListing,
  catalog: readonly Product[],
  options: MatchListingOptions = {},
): MatchResult {
  const config = options.config ?? DEFAULT_MATCHING_CONFIG;
  const products = options.catalogFilter
    ? catalog.filter(options.catalogFilter)
    : catalog;

  // Layer 1 — GTIN
  const gtinHits = matchByGtin(listing, products, config);
  if (gtinHits.length === 1) {
    const hit = gtinHits[0]!;
    return {
      action: "auto_link",
      productId: hit.productId,
      confidence: hit.score,
      method: "gtin",
      candidates: gtinHits,
      reasons: hit.reasons,
    };
  }
  if (gtinHits.length > 1) {
    return {
      action: "review",
      productId: null,
      confidence: gtinHits[0]!.score,
      method: "gtin",
      candidates: gtinHits,
      reasons: ["multiple products share GTIN — ambiguous"],
    };
  }

  // Layer 2 — brand + size + variant rules
  const ruleHits = matchByRules(listing, products, config);
  if (ruleHits.length === 1) {
    const hit = ruleHits[0]!;
    return {
      action: "auto_link",
      productId: hit.productId,
      confidence: hit.score,
      method: "rules",
      candidates: ruleHits,
      reasons: hit.reasons,
    };
  }
  if (ruleHits.length > 1) {
    return {
      action: "review",
      productId: null,
      confidence: ruleHits[0]!.score,
      method: "rules",
      candidates: ruleHits,
      reasons: ["multiple products match brand+size+variant rules"],
    };
  }

  // Layer 3 — fuzzy title within brand/category
  const fuzzyHits = matchByFuzzy(listing, products, config);
  return decideFuzzy(fuzzyHits, config);
}

function decideFuzzy(
  fuzzyHits: MatchCandidate[],
  config: MatchingConfig,
): MatchResult {
  if (fuzzyHits.length === 0) {
    return {
      action: "no_match",
      productId: null,
      confidence: 0,
      method: null,
      candidates: [],
      reasons: ["no candidates above fuzzy review floor"],
    };
  }

  const top = fuzzyHits[0]!;
  const second = fuzzyHits[1];

  if (
    second &&
    top.score - second.score < config.ambiguityEpsilon
  ) {
    return {
      action: "review",
      productId: null,
      confidence: top.score,
      method: "fuzzy",
      candidates: fuzzyHits,
      reasons: [
        `ambiguous: top scores ${top.score} and ${second.score} within ε=${config.ambiguityEpsilon}`,
      ],
    };
  }

  if (top.score >= config.fuzzyAutoThreshold) {
    return {
      action: "auto_link",
      productId: top.productId,
      confidence: top.score,
      method: "fuzzy",
      candidates: fuzzyHits,
      reasons: top.reasons,
    };
  }

  return {
    action: "review",
    productId: null,
    confidence: top.score,
    method: "fuzzy",
    candidates: fuzzyHits,
    reasons: [
      `best fuzzy score ${top.score} below auto threshold ${config.fuzzyAutoThreshold}`,
    ],
  };
}

/**
 * Batch helper: match many listings against one catalog snapshot.
 */
export function matchListings(
  listings: readonly CanonicalListing[],
  catalog: readonly Product[],
  options: MatchListingOptions = {},
): MatchResult[] {
  return listings.map((listing) => matchListing(listing, catalog, options));
}
