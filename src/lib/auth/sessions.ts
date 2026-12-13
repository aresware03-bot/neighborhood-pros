import { createHash, randomBytes } from "node:crypto";
import { sql } from "@/lib/db";

/**
 * Database-backed sessions.
 * - Raw token returned ONCE to be stored in an HttpOnly cookie; only its
 *   SHA-256 hash is persisted, so a DB leak cannot mint sessions.
 * - Absolute expiry (founder 8h, member 30d or "remember-me" style shorter for
 *   sensitive roles). Idle timeout enforced on validation.
 * - Rotation: every validation returns a fresh token; the old row is revoked
 *   and a new one issued (new token, same account), preventing fixation/reuse.
 * - Revocation: per-session or all-sessions-for-account (deactivation).
 */
const FOUNDER_TTL_MS = 8 * 60 * 60 * 1000;
const MEMBER_TTL_MS = 12 * 60 * 60 * 1000;
const IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000;

export type AccountType = "founder" | "member";

export interface ValidatedSession {
  sessionId: string;
  accountType: AccountType;
  accountId: string;
  /** Present only when rotation issued a new token. Set it on the cookie. */
  rotatedToken?: string;
}

function sha256(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  accountType: AccountType,
  accountId: string,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const ttl = accountType === "founder" ? FOUNDER_TTL_MS : MEMBER_TTL_MS;
  const expiresAt = new Date(Date.now() + ttl);
  await sql`
    SELECT auth_create_session(${sha256(token)}, ${accountType}, ${accountId}, ${expiresAt})`;
  return token;
}

/**
 * Validate a raw token. Returns null for unknown/expired/revoked sessions.
 * Enforces idle timeout and account-active state; rotates the token on success.
 */
export async function validateSession(
  token: string,
): Promise<ValidatedSession | null> {
  /**
   * Concurrency-safe rotation: the session is consumed atomically in SQL.
   * The UPDATE claims the row only if still unrevoked; a racing request on
   * the same token finds it already revoked and fails closed (forcing
   * re-authentication). There is NO grace period and NO replay window —
   * a token that loses the race is dead. This is deliberate: replay is
   * worse than one redundant login.
   */
  const newToken = randomBytes(32).toString("base64url");
  const rows = await sql`
    SELECT auth_rotate_session(
      ${sha256(token)}, ${sha256(newToken)},
      ${new Date(Date.now() - IDLE_TIMEOUT_MS)},
      ${new Date(Date.now() + FOUNDER_TTL_MS)},
      ${new Date(Date.now() + MEMBER_TTL_MS)}
    ) AS s`;
  const s = rows[0]?.s;
  if (!s || !s.account_id) return null; // rotation refused: unknown/expired/idle/revoked/inactive

  return {
    sessionId: s.old_id,
    accountType: s.account_type as AccountType,
    accountId: s.account_id,
    rotatedToken: newToken,
  };
}

/**
 * Read-only validation for RSC rendering (no rotation, no cookie writes).
 * Rotation happens in middleware (src/middleware.ts) where response cookies
 * can be set; this path only verifies the CURRENT token is still live.
 */
export async function validateSessionReadOnly(
  token: string,
): Promise<{ accountType: AccountType; accountId: string } | null> {
  const rows = await sql`
    SELECT auth_lookup_session_json(${sha256(token)}) AS s`;
  const s = rows[0]?.s;
  if (!s || s.revoked_at) return null;
  if (new Date(s.expires_at).getTime() < Date.now()) return null;
  if (new Date(s.last_seen_at).getTime() < Date.now() - IDLE_TIMEOUT_MS) return null;
  const accountTable = s.account_type === "founder" ? "founder_accounts" : "member_accounts";
  const acct = await sql`
    SELECT is_active FROM ${sql(accountTable)} WHERE id = ${s.account_id}`;
  if (!acct[0]?.is_active) return null;
  return { accountType: s.account_type as AccountType, accountId: s.account_id };
}

export async function revokeSession(token: string): Promise<void> {
  await sql`SELECT auth_revoke_session(${sha256(token)})`;
}

export async function revokeAllForAccount(
  accountType: AccountType,
  accountId: string,
): Promise<void> {
  await sql`SELECT auth_revoke_all_for_account(${accountType}, ${accountId})`;
}

// ---------- Password reset tokens (random, single-use, hashed, time-limited) ----------

export async function issuePasswordReset(
  accountType: AccountType,
  accountId: string,
  ttlMinutes = 30,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
  await sql`SELECT auth_create_reset_token(${accountType}, ${accountId}, ${sha256(token)}, ${expiresAt})`;
  return token;
}

/** Consumes a reset token. Returns the account it belongs to, or null. */
export async function consumePasswordReset(
  token: string,
): Promise<{ accountType: AccountType; accountId: string } | null> {
  const rows = await sql`
    SELECT auth_consume_reset_token_json(${sha256(token)}) AS r`;
  const r = rows[0]?.r;
  if (!r) return null;
  return { accountType: r.account_type as AccountType, accountId: r.account_id };
}

export async function setPassword(
  accountType: AccountType,
  accountId: string,
  plain: string,
): Promise<void> {
  const { hashPassword } = await import("./password");
  const h = await hashPassword(plain);
  await sql`SELECT auth_set_password(${accountType}, ${accountId}, ${h})`;
  // security: changing password revokes all existing sessions
  await revokeAllForAccount(accountType, accountId);
}

// ---------- Brute force: account lockout + per-bucket rate limiting ----------

export async function recordFailedLogin(
  accountType: AccountType,
  accountId: string,
): Promise<number> {
  await sql`SELECT auth_record_failed_login(${accountType}, ${accountId})`;
  const table = accountType === "founder" ? "founder_accounts" : "member_accounts";
  const rows = await sql`
    SELECT failed_login_count FROM ${sql(table)} WHERE id = ${accountId}`;
  return rows[0]?.failed_login_count ?? 0;
}

export async function resetFailedLogins(
  accountType: AccountType,
  accountId: string,
): Promise<void> {
  const table = accountType === "founder" ? "founder_accounts" : "member_accounts";
  await sql`
    UPDATE ${sql(table)} SET failed_login_count = 0, locked_until = NULL
    WHERE id = ${accountId}`;
}

/** Lockout threshold/behavior: 5 failures → 15-minute lock. */
export const LOCKOUT_THRESHOLD = 5;
export const LOCKOUT_MINUTES = 15;

export async function applyLockoutIfExceeded(
  accountType: AccountType,
  accountId: string,
  failedCount: number,
): Promise<boolean> {
  if (failedCount < LOCKOUT_THRESHOLD) return false;
  const table = accountType === "founder" ? "founder_accounts" : "member_accounts";
  await sql`
    UPDATE ${sql(table)} SET locked_until = now() + make_interval(mins => ${LOCKOUT_MINUTES})
    WHERE id = ${accountId}`;
  return true;
}

export function isLocked(lockedUntil: Date | string | null): boolean {
  return Boolean(lockedUntil && new Date(lockedUntil).getTime() > Date.now());
}

// ---------- Per-endpoint rate limiting (DB bucket) ----------

export async function rateLimit(
  bucket: string,
  maxHits: number,
): Promise<{ allowed: boolean; hits: number }> {
  const rows = await sql`SELECT rate_limit_hit(${bucket}) AS n`;
  const hits = Number(rows[0].n);
  return { allowed: hits <= maxHits, hits };
}
