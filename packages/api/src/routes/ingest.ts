import { Hono } from "hono";
import { z } from "zod";
import {
  createAlertRule,
  listAlertRules,
  upsertOwnPrice,
  upsertPriceObservation,
  upsertProduct,
  type UpsertObservationInput,
} from "@cpt/db";
import { dispatchAlert, evaluateRules, type AlertCandidate } from "@cpt/alerts";
import type { AppEnv } from "../app.js";

export const ingestRoutes = new Hono<AppEnv>();

const listingSchema = z.object({
  external_listing_id: z.string().min(1),
  city_id: z.string().min(1),
  store_scope: z.string().nullable().optional(),
  product_sku: z.string().optional(),
  product: z
    .object({
      sku: z.string(),
      name: z.string(),
      brand: z.string(),
      gtin: z.string().nullable().optional(),
      size_value: z.number().nullable().optional(),
      size_unit: z.string().nullable().optional(),
      variant: z.string().nullable().optional(),
    })
    .optional(),
  own_price: z.number().positive().optional(),
  match_confidence: z.number().min(0).max(1).nullable().optional(),
  match_method: z.enum(["gtin", "rules", "fuzzy", "manual"]).nullable().optional(),
  match_locked: z.boolean().optional(),
  title: z.string().nullable().optional(),
  brand: z.string().nullable().optional(),
  gtin: z.string().nullable().optional(),
  size_value: z.number().nullable().optional(),
  size_unit: z.string().nullable().optional(),
  variant: z.string().nullable().optional(),
  selling_price: z.number().nonnegative(),
  mrp: z.number().nullable().optional(),
  currency: z.string().optional(),
  in_stock: z.boolean().nullable().optional(),
  observed_at: z.string().datetime().optional(),
  fetch_job_id: z.string().nullable().optional(),
  content_hash: z.string().nullable().optional(),
  evaluate_alerts: z.boolean().optional(),
});

const bodySchema = z.object({
  listings: z.array(listingSchema).min(1),
  strategy: z
    .enum(["partner_api", "licensed_feed", "official_public", "manual_upload"])
    .default("manual_upload"),
  skip_duplicate_hash: z.boolean().optional(),
  evaluate_alerts: z.boolean().optional(),
});

/**
 * Manual / partner snapshot ingest stub.
 * Accepts normalized listings only — no live competitor fetch.
 */
ingestRoutes.post("/:competitor", async (c) => {
  const competitor = c.req.param("competitor");
  const parsed = bodySchema.safeParse(await c.req.json());
  if (!parsed.success) {
    return c.json({ error: "invalid_body", details: parsed.error.flatten() }, 400);
  }

  const db = c.get("db");
  const results: Array<Record<string, unknown>> = [];
  const alertHits: Array<Record<string, unknown>> = [];

  let rules =
    parsed.data.evaluate_alerts ||
    parsed.data.listings.some((l) => l.evaluate_alerts)
      ? await listAlertRules(db, { activeOnly: true })
      : [];

  // Ensure at least one default rule exists when evaluating and none configured
  if (
    (parsed.data.evaluate_alerts ||
      parsed.data.listings.some((l) => l.evaluate_alerts)) &&
    rules.length === 0
  ) {
    const created = await createAlertRule(db, {
      name: "default-gap",
      min_abs_inr: Number(process.env.ALERT_MIN_ABS_INR ?? 5),
      min_pct: Number(process.env.ALERT_MIN_PCT ?? 5),
      min_match_confidence: Number(
        process.env.ALERT_MIN_MATCH_CONFIDENCE ?? 0.85,
      ),
    });
    rules = [created];
  }

  for (const item of parsed.data.listings) {
    let productId: string | undefined;

    if (item.product) {
      const product = await upsertProduct(db, item.product);
      productId = product.product_id;
      if (item.own_price != null) {
        await upsertOwnPrice(db, {
          product_id: product.product_id,
          city_id: item.city_id,
          current_price: item.own_price,
          mrp: item.mrp ?? null,
          currency: item.currency,
        });
      }
    } else if (item.product_sku) {
      const product = await upsertProduct(db, {
        sku: item.product_sku,
        name: item.title ?? item.product_sku,
        brand: item.brand ?? "unknown",
        gtin: item.gtin,
        size_value: item.size_value,
        size_unit: item.size_unit,
        variant: item.variant,
      });
      productId = product.product_id;
    }

    const input: UpsertObservationInput = {
      competitor,
      external_listing_id: item.external_listing_id,
      city_id: item.city_id,
      store_scope: item.store_scope,
      product_id: productId,
      match_confidence: item.match_confidence,
      match_method: item.match_method,
      match_locked: item.match_locked,
      title: item.title,
      brand: item.brand,
      gtin: item.gtin,
      size_value: item.size_value,
      size_unit: item.size_unit,
      variant: item.variant,
      selling_price: item.selling_price,
      mrp: item.mrp,
      currency: item.currency,
      in_stock: item.in_stock,
      observed_at: item.observed_at ? new Date(item.observed_at) : undefined,
      fetch_job_id: item.fetch_job_id,
      strategy: parsed.data.strategy,
      content_hash: item.content_hash,
      skipDuplicateHash: parsed.data.skip_duplicate_hash ?? true,
    };

    const upserted = await upsertPriceObservation(db, input);
    results.push({
      listing_id: upserted.listing.listing_id,
      observation_id: upserted.observation?.observation_id ?? null,
      skipped_duplicate: upserted.skippedDuplicate,
      current_price: upserted.listing.current_price,
      product_id: upserted.listing.product_id,
    });

    const shouldEval =
      parsed.data.evaluate_alerts || item.evaluate_alerts === true;
    if (
      shouldEval &&
      productId &&
      item.own_price != null &&
      !upserted.skippedDuplicate
    ) {
      const candidate: AlertCandidate = {
        product_id: productId,
        listing_id: upserted.listing.listing_id,
        sku: item.product?.sku ?? item.product_sku,
        product_name: item.product?.name ?? item.title ?? undefined,
        city_id: item.city_id,
        competitor,
        own_price: item.own_price,
        competitor_price: item.selling_price,
        match_confidence: item.match_confidence ?? null,
        match_locked: item.match_locked ?? false,
      };
      const hits = evaluateRules(
        candidate,
        rules.map((r) => ({
          rule_id: r.rule_id,
          name: r.name,
          city_id: r.city_id,
          competitor: r.competitor,
          min_abs_inr: r.min_abs_inr,
          min_pct: r.min_pct,
          min_match_confidence: r.min_match_confidence,
          direction: r.direction,
          channels: r.channels,
          is_active: r.is_active,
        })),
      );
      for (const hit of hits) {
        const notified = await dispatchAlert(hit);
        alertHits.push({
          rule_id: hit.rule.rule_id,
          listing_id: hit.candidate.listing_id,
          reason: hit.reason,
          notified,
        });
      }
    }
  }

  return c.json(
    {
      competitor,
      strategy: parsed.data.strategy,
      ingested: results.length,
      results,
      alerts: alertHits,
    },
    201,
  );
});
