import type { DbClient } from "../client.js";
import type {
  CompetitorListing,
  PriceGapRow,
  PriceObservation,
  UpsertObservationInput,
  UpsertObservationResult,
} from "../types.js";

function mapListing(row: CompetitorListing): CompetitorListing {
  return row;
}

function mapObservation(row: PriceObservation): PriceObservation {
  return row;
}

/**
 * Insert a price observation and upsert the competitor_listings current-price projection.
 * Optionally skips duplicate observations when content_hash matches the latest row.
 */
export async function upsertPriceObservation(
  client: DbClient,
  input: UpsertObservationInput,
): Promise<UpsertObservationResult> {
  const observedAt = input.observed_at ?? new Date();
  const currency = input.currency ?? "INR";

  await client.query("BEGIN");
  try {
    const listingResult = await client.query<CompetitorListing>(
      `
      INSERT INTO competitor_listings (
        competitor, external_listing_id, city_id, store_scope,
        product_id, match_confidence, match_method, match_locked,
        title, brand, gtin, size_value, size_unit, variant,
        current_price, mrp, currency, in_stock, last_observed_at, updated_at
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, COALESCE($8, false),
        $9, $10, $11, $12, $13, $14,
        $15, $16, $17, $18, $19, now()
      )
      ON CONFLICT (competitor, external_listing_id, city_id) DO UPDATE SET
        store_scope = COALESCE(EXCLUDED.store_scope, competitor_listings.store_scope),
        product_id = COALESCE(EXCLUDED.product_id, competitor_listings.product_id),
        match_confidence = COALESCE(EXCLUDED.match_confidence, competitor_listings.match_confidence),
        match_method = COALESCE(EXCLUDED.match_method, competitor_listings.match_method),
        match_locked = CASE
          WHEN competitor_listings.match_locked THEN true
          ELSE COALESCE(EXCLUDED.match_locked, competitor_listings.match_locked)
        END,
        title = COALESCE(EXCLUDED.title, competitor_listings.title),
        brand = COALESCE(EXCLUDED.brand, competitor_listings.brand),
        gtin = COALESCE(EXCLUDED.gtin, competitor_listings.gtin),
        size_value = COALESCE(EXCLUDED.size_value, competitor_listings.size_value),
        size_unit = COALESCE(EXCLUDED.size_unit, competitor_listings.size_unit),
        variant = COALESCE(EXCLUDED.variant, competitor_listings.variant),
        current_price = CASE
          WHEN competitor_listings.last_observed_at IS NULL
            OR EXCLUDED.last_observed_at >= competitor_listings.last_observed_at
          THEN EXCLUDED.current_price
          ELSE competitor_listings.current_price
        END,
        mrp = CASE
          WHEN competitor_listings.last_observed_at IS NULL
            OR EXCLUDED.last_observed_at >= competitor_listings.last_observed_at
          THEN EXCLUDED.mrp
          ELSE competitor_listings.mrp
        END,
        currency = EXCLUDED.currency,
        in_stock = CASE
          WHEN competitor_listings.last_observed_at IS NULL
            OR EXCLUDED.last_observed_at >= competitor_listings.last_observed_at
          THEN EXCLUDED.in_stock
          ELSE competitor_listings.in_stock
        END,
        last_observed_at = CASE
          WHEN competitor_listings.last_observed_at IS NULL
            OR EXCLUDED.last_observed_at >= competitor_listings.last_observed_at
          THEN EXCLUDED.last_observed_at
          ELSE competitor_listings.last_observed_at
        END,
        updated_at = now()
      RETURNING *
      `,
      [
        input.competitor,
        input.external_listing_id,
        input.city_id,
        input.store_scope ?? null,
        input.product_id ?? null,
        input.match_confidence ?? null,
        input.match_method ?? null,
        input.match_locked ?? false,
        input.title ?? null,
        input.brand ?? null,
        input.gtin ?? null,
        input.size_value ?? null,
        input.size_unit ?? null,
        input.variant ?? null,
        input.selling_price,
        input.mrp ?? null,
        currency,
        input.in_stock ?? null,
        observedAt,
      ],
    );

    const listing = mapListing(listingResult.rows[0]!);

    if (input.skipDuplicateHash && input.content_hash) {
      const latest = await client.query<{ content_hash: string | null }>(
        `
        SELECT content_hash FROM price_observations
        WHERE listing_id = $1
        ORDER BY observed_at DESC
        LIMIT 1
        `,
        [listing.listing_id],
      );
      if (latest.rows[0]?.content_hash === input.content_hash) {
        await client.query("COMMIT");
        return { listing, observation: null, skippedDuplicate: true };
      }
    }

    const obsResult = await client.query<PriceObservation>(
      `
      INSERT INTO price_observations (
        listing_id, product_id, competitor, city_id,
        selling_price, mrp, currency, in_stock,
        observed_at, fetch_job_id, strategy, content_hash
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11, $12
      )
      RETURNING *
      `,
      [
        listing.listing_id,
        listing.product_id,
        listing.competitor,
        listing.city_id,
        input.selling_price,
        input.mrp ?? null,
        currency,
        input.in_stock ?? null,
        observedAt,
        input.fetch_job_id ?? null,
        input.strategy ?? null,
        input.content_hash ?? null,
      ],
    );

    await client.query("COMMIT");
    return {
      listing,
      observation: mapObservation(obsResult.rows[0]!),
      skippedDuplicate: false,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

export async function getProductCurrentPrices(
  client: DbClient,
  productId: string,
  cityId: string,
): Promise<{
  product_id: string;
  city_id: string;
  own: { current_price: string; mrp: string | null; currency: string; updated_at: Date } | null;
  competitors: Array<{
    listing_id: string;
    competitor: string;
    external_listing_id: string;
    current_price: string | null;
    mrp: string | null;
    currency: string;
    in_stock: boolean | null;
    match_confidence: string | null;
    match_method: string | null;
    match_locked: boolean;
    last_observed_at: Date | null;
  }>;
}> {
  const own = await client.query<{
    current_price: string;
    mrp: string | null;
    currency: string;
    updated_at: Date;
  }>(
    `
    SELECT current_price, mrp, currency, updated_at
    FROM own_prices
    WHERE product_id = $1 AND city_id = $2
    `,
    [productId, cityId],
  );

  const competitors = await client.query<{
    listing_id: string;
    competitor: string;
    external_listing_id: string;
    current_price: string | null;
    mrp: string | null;
    currency: string;
    in_stock: boolean | null;
    match_confidence: string | null;
    match_method: string | null;
    match_locked: boolean;
    last_observed_at: Date | null;
  }>(
    `
    SELECT listing_id, competitor, external_listing_id,
           current_price, mrp, currency, in_stock,
           match_confidence, match_method, match_locked, last_observed_at
    FROM competitor_listings
    WHERE product_id = $1 AND city_id = $2
    ORDER BY competitor
    `,
    [productId, cityId],
  );

  return {
    product_id: productId,
    city_id: cityId,
    own: own.rows[0] ?? null,
    competitors: competitors.rows,
  };
}

export async function getProductPriceHistory(
  client: DbClient,
  productId: string,
  cityId: string,
  from?: Date,
  to?: Date,
): Promise<PriceObservation[]> {
  const result = await client.query<PriceObservation>(
    `
    SELECT *
    FROM price_observations
    WHERE product_id = $1
      AND city_id = $2
      AND ($3::timestamptz IS NULL OR observed_at >= $3)
      AND ($4::timestamptz IS NULL OR observed_at <= $4)
    ORDER BY observed_at ASC
    `,
    [productId, cityId, from ?? null, to ?? null],
  );
  return result.rows.map(mapObservation);
}

export async function listPriceGaps(
  client: DbClient,
  opts: {
    cityId: string;
    competitor?: string;
    minPct?: number;
    minAbsInr?: number;
    limit?: number;
  },
): Promise<PriceGapRow[]> {
  const result = await client.query<PriceGapRow>(
    `
    SELECT
      p.product_id,
      p.sku,
      p.name,
      p.brand,
      op.city_id,
      cl.competitor,
      cl.listing_id,
      op.current_price AS own_price,
      cl.current_price AS competitor_price,
      (op.current_price - cl.current_price) AS abs_diff,
      CASE
        WHEN op.current_price = 0 THEN NULL
        ELSE ROUND(((op.current_price - cl.current_price) / op.current_price) * 100, 4)
      END AS pct_diff,
      cl.match_confidence,
      cl.match_method,
      cl.match_locked,
      cl.in_stock,
      cl.last_observed_at
    FROM own_prices op
    JOIN products p ON p.product_id = op.product_id
    JOIN competitor_listings cl
      ON cl.product_id = op.product_id
     AND cl.city_id = op.city_id
    WHERE op.city_id = $1
      AND cl.current_price IS NOT NULL
      AND p.is_active = true
      AND ($2::text IS NULL OR cl.competitor = $2)
      AND (
        $3::numeric IS NULL
        OR (
          op.current_price > 0
          AND ((op.current_price - cl.current_price) / op.current_price) * 100 >= $3
        )
      )
      AND ($4::numeric IS NULL OR (op.current_price - cl.current_price) >= $4)
    ORDER BY abs_diff DESC NULLS LAST
    LIMIT COALESCE($5, 100)
    `,
    [
      opts.cityId,
      opts.competitor ?? null,
      opts.minPct ?? null,
      opts.minAbsInr ?? null,
      opts.limit ?? 100,
    ],
  );
  return result.rows;
}
