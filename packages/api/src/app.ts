import { Hono } from "hono";
import type { DbClient } from "@cpt/db";
import { productsRoutes } from "./routes/products.js";
import { gapsRoutes } from "./routes/gaps.js";
import { alertsRoutes } from "./routes/alerts.js";
import { ingestRoutes } from "./routes/ingest.js";

export type AppEnv = {
  Variables: {
    db: DbClient;
  };
};

export function createApp(db: DbClient): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    c.set("db", db);
    await next();
  });

  app.get("/health", (c) => c.json({ ok: true, service: "cpt-api" }));

  app.route("/v1/products", productsRoutes);
  app.route("/v1/gaps", gapsRoutes);
  app.route("/v1/alerts/rules", alertsRoutes);
  app.route("/v1/ingest/manual", ingestRoutes);

  app.notFound((c) => c.json({ error: "not_found" }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json(
      { error: "internal_error", message: err.message },
      500,
    );
  });

  return app;
}
