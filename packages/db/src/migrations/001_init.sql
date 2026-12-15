-- Competitor price tracking core schema (plan §5)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE products (
  product_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL,
  gtin TEXT,
  name TEXT NOT NULL,
  brand TEXT NOT NULL,
  size_value NUMERIC(12, 4),
  size_unit TEXT,
  variant TEXT,
  category_id TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT products_sku_unique UNIQUE (sku)
);

CREATE INDEX products_gtin_idx ON products (gtin) WHERE gtin IS NOT NULL;
CREATE INDEX products_active_idx ON products (is_active) WHERE is_active;

-- City-scoped own prices (mirrored for reproducible historical diffs)
CREATE TABLE own_prices (
  product_id UUID NOT NULL REFERENCES products (product_id) ON DELETE CASCADE,
  city_id TEXT NOT NULL,
  current_price NUMERIC(12, 2) NOT NULL,
  mrp NUMERIC(12, 2),
  currency TEXT NOT NULL DEFAULT 'INR',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, city_id)
);

CREATE TABLE competitor_listings (
  listing_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  competitor TEXT NOT NULL,
  external_listing_id TEXT NOT NULL,
  product_id UUID REFERENCES products (product_id) ON DELETE SET NULL,
  match_confidence NUMERIC(4, 3),
  match_method TEXT CHECK (
    match_method IS NULL
    OR match_method IN ('gtin', 'rules', 'fuzzy', 'manual')
  ),
  match_locked BOOLEAN NOT NULL DEFAULT false,
  title TEXT,
  brand TEXT,
  gtin TEXT,
  size_value NUMERIC(12, 4),
  size_unit TEXT,
  variant TEXT,
  current_price NUMERIC(12, 2),
  mrp NUMERIC(12, 2),
  currency TEXT NOT NULL DEFAULT 'INR',
  in_stock BOOLEAN,
  city_id TEXT NOT NULL,
  store_scope TEXT,
  last_observed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT competitor_listings_unique UNIQUE (competitor, external_listing_id, city_id)
);

CREATE INDEX competitor_listings_product_city_idx
  ON competitor_listings (product_id, city_id)
  WHERE product_id IS NOT NULL;

CREATE INDEX competitor_listings_match_backlog_idx
  ON competitor_listings (city_id, match_confidence)
  WHERE product_id IS NULL OR match_confidence < 0.85;

CREATE TABLE price_observations (
  observation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES competitor_listings (listing_id) ON DELETE CASCADE,
  product_id UUID REFERENCES products (product_id) ON DELETE SET NULL,
  competitor TEXT NOT NULL,
  city_id TEXT NOT NULL,
  selling_price NUMERIC(12, 2) NOT NULL,
  mrp NUMERIC(12, 2),
  currency TEXT NOT NULL DEFAULT 'INR',
  in_stock BOOLEAN,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  fetch_job_id TEXT,
  strategy TEXT,
  content_hash TEXT
);

CREATE INDEX price_observations_product_competitor_observed_idx
  ON price_observations (product_id, competitor, observed_at DESC);

CREATE INDEX price_observations_listing_observed_idx
  ON price_observations (listing_id, observed_at DESC);

CREATE INDEX price_observations_observed_at_idx
  ON price_observations (observed_at DESC);

-- Optional audit of match link/unlink decisions
CREATE TABLE match_events (
  event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES competitor_listings (listing_id) ON DELETE CASCADE,
  product_id UUID REFERENCES products (product_id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('link', 'unlink', 'lock', 'unlock', 'suppress')),
  match_method TEXT,
  match_confidence NUMERIC(4, 3),
  actor TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX match_events_listing_idx ON match_events (listing_id, created_at DESC);

CREATE TABLE alert_rules (
  rule_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  city_id TEXT,
  competitor TEXT,
  min_abs_inr NUMERIC(12, 2),
  min_pct NUMERIC(8, 4),
  min_match_confidence NUMERIC(4, 3) NOT NULL DEFAULT 0.850,
  direction TEXT NOT NULL DEFAULT 'competitor_cheaper'
    CHECK (direction IN ('competitor_cheaper', 'competitor_dearer', 'either')),
  channels JSONB NOT NULL DEFAULT '["slack","email"]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT alert_rules_threshold_chk CHECK (
    min_abs_inr IS NOT NULL OR min_pct IS NOT NULL
  )
);

CREATE INDEX alert_rules_active_idx ON alert_rules (is_active) WHERE is_active;

CREATE TABLE alert_events (
  alert_event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id UUID REFERENCES alert_rules (rule_id) ON DELETE SET NULL,
  product_id UUID NOT NULL REFERENCES products (product_id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES competitor_listings (listing_id) ON DELETE CASCADE,
  city_id TEXT NOT NULL,
  competitor TEXT NOT NULL,
  own_price NUMERIC(12, 2) NOT NULL,
  competitor_price NUMERIC(12, 2) NOT NULL,
  abs_diff NUMERIC(12, 2) NOT NULL,
  pct_diff NUMERIC(12, 4) NOT NULL,
  channels JSONB NOT NULL,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX alert_events_created_idx ON alert_events (created_at DESC);
CREATE INDEX alert_events_product_idx ON alert_events (product_id, city_id, created_at DESC);
