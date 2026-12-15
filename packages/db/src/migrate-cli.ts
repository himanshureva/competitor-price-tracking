#!/usr/bin/env node
import { createPool, closePool } from "./client.js";
import { migrate } from "./migrate.js";

async function main(): Promise<void> {
  const useTest = process.argv.includes("--test");
  const url = useTest
    ? process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL
    : process.env.DATABASE_URL;

  if (!url) {
    console.error(
      useTest
        ? "DATABASE_URL_TEST or DATABASE_URL is required"
        : "DATABASE_URL is required",
    );
    process.exit(1);
  }

  const pool = createPool(url);
  try {
    const { applied } = await migrate(pool);
    if (applied.length === 0) {
      console.log("No pending migrations.");
    } else {
      console.log(`Applied: ${applied.join(", ")}`);
    }
  } finally {
    await pool.end();
    await closePool();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
