import type { DbClient } from "../client.js";
import type { OwnPrice, Product } from "../types.js";

export interface UpsertProductInput {
  sku: string;
  name: string;
  brand: string;
  gtin?: string | null;
  size_value?: number | null;
  size_unit?: string | null;
  variant?: string | null;
  category_id?: string | null;
  is_active?: boolean;
}

export async function upsertProduct(
  client: DbClient,
  input: UpsertProductInput,
): Promise<Product> {
  const result = await client.query<Product>(
    `
    INSERT INTO products (
      sku, gtin, name, brand, size_value, size_unit, variant, category_id, is_active, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9, true), now()
    )
    ON CONFLICT (sku) DO UPDATE SET
      gtin = COALESCE(EXCLUDED.gtin, products.gtin),
      name = EXCLUDED.name,
      brand = EXCLUDED.brand,
      size_value = COALESCE(EXCLUDED.size_value, products.size_value),
      size_unit = COALESCE(EXCLUDED.size_unit, products.size_unit),
      variant = COALESCE(EXCLUDED.variant, products.variant),
      category_id = COALESCE(EXCLUDED.category_id, products.category_id),
      is_active = COALESCE(EXCLUDED.is_active, products.is_active),
      updated_at = now()
    RETURNING *
    `,
    [
      input.sku,
      input.gtin ?? null,
      input.name,
      input.brand,
      input.size_value ?? null,
      input.size_unit ?? null,
      input.variant ?? null,
      input.category_id ?? null,
      input.is_active ?? null,
    ],
  );
  return result.rows[0]!;
}

export async function upsertOwnPrice(
  client: DbClient,
  input: {
    product_id: string;
    city_id: string;
    current_price: number;
    mrp?: number | null;
    currency?: string;
  },
): Promise<OwnPrice> {
  const result = await client.query<OwnPrice>(
    `
    INSERT INTO own_prices (product_id, city_id, current_price, mrp, currency, updated_at)
    VALUES ($1, $2, $3, $4, COALESCE($5, 'INR'), now())
    ON CONFLICT (product_id, city_id) DO UPDATE SET
      current_price = EXCLUDED.current_price,
      mrp = COALESCE(EXCLUDED.mrp, own_prices.mrp),
      currency = EXCLUDED.currency,
      updated_at = now()
    RETURNING *
    `,
    [
      input.product_id,
      input.city_id,
      input.current_price,
      input.mrp ?? null,
      input.currency ?? null,
    ],
  );
  return result.rows[0]!;
}

export async function getProduct(
  client: DbClient,
  productId: string,
): Promise<Product | null> {
  const result = await client.query<Product>(
    `SELECT * FROM products WHERE product_id = $1`,
    [productId],
  );
  return result.rows[0] ?? null;
}
