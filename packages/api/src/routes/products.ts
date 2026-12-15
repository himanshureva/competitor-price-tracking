import { Hono } from "hono";
import {
  getProduct,
  getProductCurrentPrices,
  getProductPriceHistory,
} from "@cpt/db";
import type { AppEnv } from "../app.js";

export const productsRoutes = new Hono<AppEnv>();

productsRoutes.get("/:id/prices", async (c) => {
  const productId = c.req.param("id");
  const city = c.req.query("city");
  if (!city) {
    return c.json({ error: "city_required" }, 400);
  }

  const db = c.get("db");
  const product = await getProduct(db, productId);
  if (!product) {
    return c.json({ error: "product_not_found" }, 404);
  }

  const prices = await getProductCurrentPrices(db, productId, city);
  return c.json({
    product: {
      product_id: product.product_id,
      sku: product.sku,
      name: product.name,
      brand: product.brand,
    },
    ...prices,
  });
});

productsRoutes.get("/:id/price-history", async (c) => {
  const productId = c.req.param("id");
  const city = c.req.query("city");
  if (!city) {
    return c.json({ error: "city_required" }, 400);
  }

  const fromRaw = c.req.query("from");
  const toRaw = c.req.query("to");
  const from = fromRaw ? new Date(fromRaw) : undefined;
  const to = toRaw ? new Date(toRaw) : undefined;

  if (from && Number.isNaN(from.getTime())) {
    return c.json({ error: "invalid_from" }, 400);
  }
  if (to && Number.isNaN(to.getTime())) {
    return c.json({ error: "invalid_to" }, 400);
  }

  const db = c.get("db");
  const product = await getProduct(db, productId);
  if (!product) {
    return c.json({ error: "product_not_found" }, 404);
  }

  const observations = await getProductPriceHistory(
    db,
    productId,
    city,
    from,
    to,
  );

  return c.json({
    product_id: productId,
    city_id: city,
    observations,
  });
});
