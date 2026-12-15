import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { DbClient } from "./client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function migrationsDir(): string {
  // Prefer SQL next to this module (src/ or dist/); fall back to src when running from dist.
  const candidates = [
    path.join(__dirname, "migrations"),
    path.join(__dirname, "../src/migrations"),
  ];
  for (const dir of candidates) {
    if (existsSync(dir)) return dir;
  }
  return candidates[0]!;
}

export async function listMigrationFiles(dir = migrationsDir()): Promise<string[]> {
  const entries = await readdir(dir);
  return entries
    .filter((f) => f.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));
}

export async function ensureMigrationsTable(client: DbClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

export async function appliedVersions(client: DbClient): Promise<Set<string>> {
  await ensureMigrationsTable(client);
  const result = await client.query<{ version: string }>(
    "SELECT version FROM schema_migrations ORDER BY version",
  );
  return new Set(result.rows.map((r) => r.version));
}

export async function migrate(
  client: DbClient,
  dir = migrationsDir(),
): Promise<{ applied: string[] }> {
  const files = await listMigrationFiles(dir);
  const done = await appliedVersions(client);
  const applied: string[] = [];

  for (const file of files) {
    const version = file.replace(/\.sql$/, "");
    if (done.has(version)) continue;

    const sql = await readFile(path.join(dir, file), "utf8");
    // Strip the schema_migrations create from 001 if present — we already ensure it.
    const body = sql.replace(
      /CREATE TABLE IF NOT EXISTS schema_migrations[\s\S]*?;\n*/m,
      "",
    );

    await client.query("BEGIN");
    try {
      await client.query(body);
      await client.query(
        "INSERT INTO schema_migrations (version) VALUES ($1)",
        [version],
      );
      await client.query("COMMIT");
      applied.push(version);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  }

  return { applied };
}

export function checksum(sql: string): string {
  return createHash("sha256").update(sql).digest("hex");
}
