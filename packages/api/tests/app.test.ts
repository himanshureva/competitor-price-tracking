import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

/** Minimal stub DB that rejects unexpected queries. */
function stubDb(handlers: Record<string, unknown> = {}) {
  return {
    query: async (sql: string, _params?: unknown[]) => {
      const key = Object.keys(handlers).find((k) => sql.includes(k));
      if (key) {
        const value = handlers[key];
        return typeof value === "function"
          ? (value as (sql: string) => unknown)(sql)
          : value;
      }
      if (sql.includes("SELECT") && sql.includes("products WHERE product_id")) {
        return { rows: [] };
      }
      return { rows: [], rowCount: 0 };
    },
  };
}

describe("API app", () => {
  it("health check", async () => {
    const app = createApp(stubDb() as never);
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, service: "cpt-api" });
  });

  it("requires city for product prices", async () => {
    const app = createApp(stubDb() as never);
    const res = await app.request("/v1/products/p1/prices");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "city_required" });
  });

  it("returns 404 for missing product prices", async () => {
    const app = createApp(stubDb() as never);
    const res = await app.request("/v1/products/missing/prices?city=blr");
    expect(res.status).toBe(404);
  });

  it("rejects alert rule without thresholds", async () => {
    const app = createApp(stubDb() as never);
    const res = await app.request("/v1/alerts/rules", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "no-threshold" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("threshold_required");
  });

  it("requires city for gaps", async () => {
    const app = createApp(stubDb() as never);
    const res = await app.request("/v1/gaps");
    expect(res.status).toBe(400);
  });

  it("rejects invalid manual ingest body", async () => {
    const app = createApp(stubDb() as never);
    const res = await app.request("/v1/ingest/manual/blinkit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ listings: [] }),
    });
    expect(res.status).toBe(400);
  });
});
