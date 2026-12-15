import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { migrate, listMigrationFiles, appliedVersions } from "../src/migrate.js";

const url =
  process.env.DATABASE_URL_TEST ??
  process.env.DATABASE_URL ??
  "postgres://cpt:cpt@localhost:5432/cpt_test";

const hasDb = await (async () => {
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    await client.end();
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasDb)("migrations", () => {
  const pool = new pg.Pool({ connectionString: url });

  beforeAll(async () => {
    await pool.query(`
      DROP SCHEMA public CASCADE;
      CREATE SCHEMA public;
      GRANT ALL ON SCHEMA public TO cpt;
      GRANT ALL ON SCHEMA public TO public;
    `);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("lists SQL migration files in order", async () => {
    const files = await listMigrationFiles();
    expect(files.length).toBeGreaterThan(0);
    expect(files[0]).toMatch(/^001_/);
    expect(files).toEqual([...files].sort());
  });

  it("applies migrations idempotently and creates core tables", async () => {
    const first = await migrate(pool);
    expect(first.applied).toContain("001_init");

    const second = await migrate(pool);
    expect(second.applied).toEqual([]);

    const versions = await appliedVersions(pool);
    expect(versions.has("001_init")).toBe(true);

    const tables = await pool.query<{ tablename: string }>(
      `
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename = ANY($1)
      ORDER BY tablename
      `,
      [
        [
          "products",
          "own_prices",
          "competitor_listings",
          "price_observations",
          "match_events",
          "alert_rules",
          "alert_events",
          "schema_migrations",
        ],
      ],
    );
    expect(tables.rows.map((r) => r.tablename)).toEqual([
      "alert_events",
      "alert_rules",
      "competitor_listings",
      "match_events",
      "own_prices",
      "price_observations",
      "products",
      "schema_migrations",
    ]);
  });

  it("enforces unique competitor listing key and supports upsert path", async () => {
    await migrate(pool);

    const product = await pool.query<{ product_id: string }>(
      `
      INSERT INTO products (sku, name, brand, gtin)
      VALUES ('SKU-1', 'Amul Milk 500ml', 'Amul', '8901030')
      RETURNING product_id
      `,
    );
    const productId = product.rows[0]!.product_id;

    await pool.query(
      `
      INSERT INTO competitor_listings (
        competitor, external_listing_id, city_id, product_id,
        current_price, match_confidence, match_method, last_observed_at
      ) VALUES ('blinkit', 'ext-1', 'blr', $1, 40, 0.95, 'gtin', now())
      `,
      [productId],
    );

    await expect(
      pool.query(
        `
        INSERT INTO competitor_listings (
          competitor, external_listing_id, city_id, current_price
        ) VALUES ('blinkit', 'ext-1', 'blr', 41)
        `,
      ),
    ).rejects.toThrow(/unique/i);

    const { upsertPriceObservation } = await import("../src/queries/prices.js");
    const result = await upsertPriceObservation(pool, {
      competitor: "blinkit",
      external_listing_id: "ext-1",
      city_id: "blr",
      product_id: productId,
      selling_price: 38,
      mrp: 45,
      in_stock: true,
      match_confidence: 0.95,
      match_method: "gtin",
      strategy: "manual_upload",
      content_hash: "h1",
    });

    expect(result.skippedDuplicate).toBe(false);
    expect(result.observation).not.toBeNull();
    expect(Number(result.listing.current_price)).toBe(38);

    const dup = await upsertPriceObservation(pool, {
      competitor: "blinkit",
      external_listing_id: "ext-1",
      city_id: "blr",
      product_id: productId,
      selling_price: 38,
      strategy: "manual_upload",
      content_hash: "h1",
      skipDuplicateHash: true,
    });
    expect(dup.skippedDuplicate).toBe(true);
    expect(dup.observation).toBeNull();

    const count = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM price_observations WHERE listing_id = $1`,
      [result.listing.listing_id],
    );
    expect(count.rows[0]!.n).toBe("1");
  });
});
