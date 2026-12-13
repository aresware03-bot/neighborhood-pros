/**
 * Migration runner. Applies .sql files in supabase/migrations in filename order,
 * tracking applied ones in schema_migrations. Idempotent.
 * Usage: npx tsx scripts/db/migrate.ts [--reset]
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = postgres(process.env.DATABASE_URL!, {
  prepare: false,
  max_lifetime: 1,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- postgres.js v4 runtime accepts an array of type defs; the bundled .d.ts lags
    types: [{ to: 1082, from: 1082, serialize: (x: string) => x, parse: (x: string) => x }] as any,
  connection: process.env.DEMO_MODE === "true"
    ? { "app.demo_seed": "approved" }
    : {},
});

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

async function main() {
  const reset = process.argv.includes("--reset");
  if (reset) {
    // DEV ONLY: drops and recreates the public schema.
    if (process.env.DEMO_MODE !== "true") {
      throw new Error("--reset requires DEMO_MODE=true");
    }
    await sql.unsafe(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`);
    console.log("Schema reset.");
  }

  await sql`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`;

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const applied = await sql`SELECT 1 FROM schema_migrations WHERE name = ${file}`;
    if (applied.length > 0) {
      console.log(`= ${file} (already applied)`);
      continue;
    }
    const statement = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    try {
      await sql.begin(async (tx) => {
        await tx.unsafe(statement);
        await tx`INSERT INTO schema_migrations (name) VALUES (${file})`;
      });
      console.log(`+ ${file} (applied)`);
    } catch (err) {
      console.error(`! ${file} FAILED:`, err instanceof Error ? err.message : err);
      process.exitCode = 1;
      break;
    }
  }
  await sql.end();
}

main();
