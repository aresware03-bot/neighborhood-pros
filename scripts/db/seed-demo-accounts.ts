/**
 * Sets real argon2id hashes on the demo accounts created by 0006_demo_seed.sql.
 * DEV ONLY: refuses to run unless DEMO_MODE=true.
 * Passwords come from env — never hardcoded here:
 *   DEMO_OWNER_PASSWORD, DEMO_OPS_PASSWORD, DEMO_FINANCE_PASSWORD,
 *   DEMO_MEMBER1_PASSWORD, DEMO_MEMBER2_PASSWORD
 * Usage: npx tsx scripts/db/seed-demo-accounts.ts
 */
import postgres from "postgres";
import { config } from "dotenv";
import { hashPassword } from "../../src/lib/auth/password";

config({ path: ".env.local" });

if (process.env.DEMO_MODE !== "true") {
  console.error("REFUSED: DEMO_MODE must be true. Demo accounts are dev-only.");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL!, { prepare: false });

const targets: Array<[string, string, "founder_accounts" | "member_accounts"]> = [
  ["owner@neighborhoodpros.test", "DEMO_OWNER_PASSWORD", "founder_accounts"],
  ["ops@neighborhoodpros.test", "DEMO_OPS_PASSWORD", "founder_accounts"],
  ["finance@neighborhoodpros.test", "DEMO_FINANCE_PASSWORD", "founder_accounts"],
];

async function main() {
  let anyMissing = false;
  for (const [email, envVar, table] of targets) {
    const pw = process.env[envVar];
    if (!pw || pw.length < 12) {
      console.error(`SKIP ${email}: set ${envVar} (min 12 chars)`);
      anyMissing = true;
      continue;
    }
    const h = await hashPassword(pw);
    await sql`UPDATE ${sql(table)} SET password_hash = ${h}
      WHERE email = ${email} AND is_demo_account`;
    console.log(`+ ${email} password set (argon2id)`);
  }
  await sql.end();
  if (anyMissing) process.exitCode = 2;
}

main();
