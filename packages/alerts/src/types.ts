import type { AlertDirection } from "@cpt/db";

export interface AlertCandidate {
  product_id: string;
  listing_id: string;
  sku?: string;
  product_name?: string;
  city_id: string;
  competitor: string;
  own_price: number;
  competitor_price: number;
  match_confidence: number | null;
  match_locked: boolean;
}

export interface AlertRuleLike {
  rule_id?: string;
  name?: string;
  city_id?: string | null;
  competitor?: string | null;
  min_abs_inr?: number | string | null;
  min_pct?: number | string | null;
  min_match_confidence?: number | string;
  direction?: AlertDirection;
  channels?: string[];
  is_active?: boolean;
}

export interface PriceDiff {
  abs_diff: number;
  pct_diff: number;
  /** Positive when own is higher than competitor (competitor cheaper). */
  signed_abs: number;
}

export interface AlertMatch {
  candidate: AlertCandidate;
  rule: AlertRuleLike;
  diff: PriceDiff;
  reason: string;
  channels: string[];
}

export interface NotifyResult {
  channel: string;
  ok: boolean;
  stubbed: boolean;
  detail?: string;
}
