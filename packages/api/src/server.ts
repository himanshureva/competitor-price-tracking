import { serve } from "@hono/node-server";
import { createPool, migrate } from "@cpt/db";
import { createApp } from "./app.js";

async function main(): Promise<void> {
  const pool = createPool();
  const { applied } = await migrate(pool);
  if (applied.length) {
    console.log(`Migrations applied: ${applied.join(", ")}`);
  }

  const app = createApp(pool);
  const port = Number(process.env.PORT ?? 3000);
  const hostname = process.env.HOST ?? "0.0.0.0";

  console.log(`cpt-api listening on http://${hostname}:${port}`);
  serve({ fetch: app.fetch, port, hostname });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
