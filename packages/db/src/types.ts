export type MatchMethod = "gtin" | "rules" | "fuzzy" | "manual";

export type CompetitorId = "blinkit" | "instamart" | "zepto" | string;

export type FetchStrategy =
  | "partner_api"
  | "licensed_feed"
  | "official_public"
  | "manual_upload";

export type AlertDirection =
  | "competitor_cheaper"
  | "competitor_dearer"
  | "either";

export interface Product {
  product_id: string;
  sku: string;
  gtin: string | null;
  name: string;
  brand: string;
  size_value: string | null;
  size_unit: string | null;
  variant: string | null;
  category_id: string | null;
  is_active: boolean;
  updated_at: Date;
}

export interface OwnPrice {
  product_id: string;
  city_id: string;
  current_price: string;
  mrp: string | null;
  currency: string;
  updated_at: Date;
}

export interface CompetitorListing {
  listing_id: string;
  competitor: string;
  external_listing_id: string;
  product_id: string | null;
  match_confidence: string | null;
  match_method: MatchMethod | null;
  match_locked: boolean;
  title: string | null;
  brand: string | null;
  gtin: string | null;
  size_value: string | null;
  size_unit: string | null;
  variant: string | null;
  current_price: string | null;
  mrp: string | null;
  currency: string;
  in_stock: boolean | null;
  city_id: string;
  store_scope: string | null;
  last_observed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface PriceObservation {
  observation_id: string;
  listing_id: string;
  product_id: string | null;
  competitor: string;
  city_id: string;
  selling_price: string;
  mrp: string | null;
  currency: string;
  in_stock: boolean | null;
  observed_at: Date;
  fetch_job_id: string | null;
  strategy: string | null;
  content_hash: string | null;
}

export interface MatchEvent {
  event_id: string;
  listing_id: string;
  product_id: string | null;
  action: "link" | "unlink" | "lock" | "unlock" | "suppress";
  match_method: MatchMethod | null;
  match_confidence: string | null;
  actor: string | null;
  notes: string | null;
  created_at: Date;
}

export interface AlertRule {
  rule_id: string;
  name: string;
  city_id: string | null;
  competitor: string | null;
  min_abs_inr: string | null;
  min_pct: string | null;
  min_match_confidence: string;
  direction: AlertDirection;
  channels: string[];
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface AlertEvent {
  alert_event_id: string;
  rule_id: string | null;
  product_id: string;
  listing_id: string;
  city_id: string;
  competitor: string;
  own_price: string;
  competitor_price: string;
  abs_diff: string;
  pct_diff: string;
  channels: string[];
  payload: Record<string, unknown> | null;
  created_at: Date;
}

export interface UpsertObservationInput {
  competitor: string;
  external_listing_id: string;
  city_id: string;
  store_scope?: string | null;
  product_id?: string | null;
  match_confidence?: number | null;
  match_method?: MatchMethod | null;
  match_locked?: boolean;
  title?: string | null;
  brand?: string | null;
  gtin?: string | null;
  size_value?: number | null;
  size_unit?: string | null;
  variant?: string | null;
  selling_price: number;
  mrp?: number | null;
  currency?: string;
  in_stock?: boolean | null;
  observed_at?: Date;
  fetch_job_id?: string | null;
  strategy?: FetchStrategy | string | null;
  content_hash?: string | null;
  /** When true, skip inserting an observation if content_hash matches the latest. */
  skipDuplicateHash?: boolean;
}

export interface UpsertObservationResult {
  listing: CompetitorListing;
  observation: PriceObservation | null;
  skippedDuplicate: boolean;
}

export interface PriceGapRow {
  product_id: string;
  sku: string;
  name: string;
  brand: string;
  city_id: string;
  competitor: string;
  listing_id: string;
  own_price: string;
  competitor_price: string;
  abs_diff: string;
  pct_diff: string;
  match_confidence: string | null;
  match_method: MatchMethod | null;
  match_locked: boolean;
  in_stock: boolean | null;
  last_observed_at: Date | null;
}
