import { Hono } from "hono";
import { listPriceGaps } from "@cpt/db";
import type { AppEnv } from "../app.js";

export const gapsRoutes = new Hono<AppEnv>();

gapsRoutes.get("/", async (c) => {
  const city = c.req.query("city");
  if (!city) {
    return c.json({ error: "city_required" }, 400);
  }

  const competitor = c.req.query("competitor") || undefined;
  const minPctRaw = c.req.query("min_pct");
  const minAbsRaw = c.req.query("min_abs");
  const limitRaw = c.req.query("limit");

  const minPct = minPctRaw != null ? Number(minPctRaw) : undefined;
  const minAbsInr = minAbsRaw != null ? Number(minAbsRaw) : undefined;
  const limit = limitRaw != null ? Number(limitRaw) : undefined;

  if (minPct != null && Number.isNaN(minPct)) {
    return c.json({ error: "invalid_min_pct" }, 400);
  }
  if (minAbsInr != null && Number.isNaN(minAbsInr)) {
    return c.json({ error: "invalid_min_abs" }, 400);
  }

  const db = c.get("db");
  const gaps = await listPriceGaps(db, {
    cityId: city,
    competitor,
    minPct,
    minAbsInr,
    limit,
  });

  return c.json({ city_id: city, count: gaps.length, gaps });
});
