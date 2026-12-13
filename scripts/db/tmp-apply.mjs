import postgres from "postgres";
import { config } from "dotenv";
import { readFileSync } from "node:fs";
config({ path: ".env.local" });
const sql = postgres(process.env.DATABASE_URL, { prepare: false });
const seg = readFileSync("supabase/migrations/0005_rls.sql", "utf8").split("-- 0005 addendum 5")[1];
await sql.unsafe("DROP FUNCTION IF EXISTS auth_rotate_session(text,text,timestamptz,timestamptz);\n" + seg);
console.log("rotation fn updated");
await sql.end();
