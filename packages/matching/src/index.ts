/**
 * @competitor-price-tracking/matching
 *
 * Matching ladder (§4):
 * 1. GTIN exact
 * 2. Brand + size + variant rules
 * 3. Fuzzy title within brand/category (ambiguity → review)
 * 4. Manual override helpers (link / unlink / lock)
 */

export type {
  CanonicalListing,
  MatchAction,
  MatchBinding,
  MatchCandidate,
  MatchMethod,
  MatchOverrideEvent,
  MatchResult,
  MatchingConfig,
  NormalizedSize,
  OverrideAction,
  OverrideInput,
  OverrideResult,
  Product,
  SizeUnit,
} from "./types.js";

export { DEFAULT_MATCHING_CONFIG } from "./types.js";

export { normalizeBrand, brandsEqual } from "./normalize/brand.js";
export {
  normalizeSize,
  parseSizeFromText,
  sizesEqual,
  resolveProductSize,
  resolveListingSize,
} from "./normalize/size.js";
export { variantTokens, variantsCompatible } from "./normalize/variant.js";
export {
  titleTokens,
  titleSimilarity,
  diceCoefficient,
  tokenJaccard,
} from "./normalize/title.js";
export { normalizeGtin, gtinsEqual } from "./normalize/gtin.js";

export { matchByGtin } from "./matchers/gtin.js";
export { matchByRules } from "./matchers/rules.js";
export { matchByFuzzy } from "./matchers/fuzzy.js";
export type { FuzzyMatchOptions } from "./matchers/fuzzy.js";

export { matchListing, matchListings } from "./ladder.js";
export type { MatchListingOptions } from "./ladder.js";

export {
  makeListingKey,
  applyOverride,
  linkMatch,
  unlinkMatch,
  lockMatch,
  unlockMatch,
  markNoEquivalent,
  canAutoRematch,
} from "./overrides.js";
