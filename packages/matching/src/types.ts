/** Match method persisted on competitor_listings.match_method */
export type MatchMethod = "gtin" | "rules" | "fuzzy" | "manual";

/** Outcome of running the matching ladder against a catalog */
export type MatchAction = "auto_link" | "review" | "no_match";

/** Base size units used after normalization */
export type SizeUnit = "g" | "ml" | "pcs";

export interface NormalizedSize {
  value: number;
  unit: SizeUnit;
}

/** Internal catalog product (subset needed for matching) */
export interface Product {
  productId: string;
  sku?: string;
  gtin?: string | null;
  name: string;
  brand: string;
  sizeValue?: number | null;
  sizeUnit?: string | null;
  /** Free-text variant: flavor, fat %, diet, pack-of-N, etc. */
  variant?: string | null;
  categoryId?: string | null;
  isActive?: boolean;
}

/**
 * Canonical competitor listing after normalize stage.
 * Mirrors plan §3 fields used by matching.
 */
export interface CanonicalListing {
  competitor: string;
  externalListingId: string;
  title: string;
  brand?: string | null;
  gtin?: string | null;
  sizeValue?: number | null;
  sizeUnit?: string | null;
  variant?: string | null;
  categoryId?: string | null;
  cityId?: string | null;
}

export interface MatchCandidate {
  productId: string;
  score: number;
  method: MatchMethod;
  reasons: string[];
}

export interface MatchResult {
  action: MatchAction;
  /** Product to auto-link when action === "auto_link" */
  productId: string | null;
  confidence: number;
  method: MatchMethod | null;
  candidates: MatchCandidate[];
  reasons: string[];
}

/** In-memory / DTO shape for a listing↔product binding (storage maps this) */
export interface MatchBinding {
  listingKey: string;
  productId: string | null;
  matchConfidence: number | null;
  matchMethod: MatchMethod | null;
  matchLocked: boolean;
  /** Ops marked "no competitor equivalent" */
  noEquivalent?: boolean;
  updatedAt: string;
  updatedBy?: string | null;
}

export type OverrideAction = "link" | "unlink" | "lock" | "unlock" | "mark_no_equivalent";

export interface OverrideInput {
  listingKey: string;
  action: OverrideAction;
  /** Required for link */
  productId?: string | null;
  actor?: string | null;
  /** When locking after confirm; default true on link */
  lock?: boolean;
  at?: Date;
}

export interface OverrideResult {
  binding: MatchBinding;
  previous: MatchBinding | null;
  event: MatchOverrideEvent;
}

export interface MatchOverrideEvent {
  listingKey: string;
  action: OverrideAction;
  productId: string | null;
  actor: string | null;
  at: string;
  matchLocked: boolean;
}

export interface MatchingConfig {
  /** Auto-link fuzzy scores at or above this (plan default ~0.88) */
  fuzzyAutoThreshold: number;
  /** Propose for review when score is in [fuzzyReviewFloor, fuzzyAutoThreshold) */
  fuzzyReviewFloor: number;
  /** If top-2 fuzzy scores differ by less than this, force review */
  ambiguityEpsilon: number;
  /** Typical confidence ranges from plan §4 */
  gtinConfidence: number;
  rulesConfidence: number;
}

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  fuzzyAutoThreshold: 0.88,
  fuzzyReviewFloor: 0.55,
  ambiguityEpsilon: 0.03,
  gtinConfidence: 0.98,
  rulesConfidence: 0.9,
};
