import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import { env, providers } from "@/lib/env";
import { verifyPassword } from "./password";
import {
  createSession,
  validateSession,
  revokeSession,
  recordFailedLogin,
  resetFailedLogins,
  applyLockoutIfExceeded,
  isLocked,
  rateLimit,
} from "./sessions";
import { auditLog } from "./audit";

export const SESSION_COOKIE = "np_session";

/**
 * Cookie: HttpOnly (no JS access), SameSite=Lax (CSRF mitigation; Secure in
 * production over HTTPS), host-only, path=/.
 */
export async function setSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export type LoginResult =
  | { ok: true; accountType: "founder" | "member"; accountId: string }
  | { ok: false; error: string };

/**
 * Shared login flow for both portals.
 * Enumeration-safe: all failure paths return the same generic message.
 */
export async function login(
  accountType: "founder" | "member",
  email: string,
  password: string,
  ipBucket: string,
  totpCode?: string,
): Promise<LoginResult> {
  const GENERIC = "Invalid email or password.";

  // Endpoint rate limit (per IP bucket): 10 attempts / 10 min
  const rl = await rateLimit(`login:${accountType}:${ipBucket}`, 10);
  if (!rl.allowed) {
    await auditLog({ actorType: "system", action: "login.rate_limited",
      entityType: "auth", details: { accountType } });
    return { ok: false, error: "Too many attempts. Try again later." };
  }

  // Lookup via SECURITY DEFINER function (no direct table access)
  const fn = accountType === "founder" ? "auth_lookup_founder_json" : "auth_lookup_member_json";
  const rows = await sql`
    SELECT ${sql(fn)}(${email.toLowerCase()}) AS acct`;
  const acct = rows[0]?.acct;

  if (!acct) {
    await auditLog({ actorType: "system", action: "login.failed_unknown_user",
      entityType: "auth", details: { accountType } });
    return { ok: false, error: GENERIC };
  }

  if (!acct.is_active) {
    await auditLog({ actorType: "system", action: "login.deactivated_account",
      entityType: "auth", entityId: acct.id, details: { accountType } });
    return { ok: false, error: GENERIC };
  }

  if (isLocked(acct.locked_until)) {
    await auditLog({ actorType: "system", action: "login.locked_out",
      entityType: "auth", entityId: acct.id, details: { accountType } });
    return { ok: false, error: GENERIC };
  }

  // Demo accounts cannot authenticate outside DEMO_MODE
  if (acct.is_demo_account && !providers.demoMode) {
    await auditLog({ actorType: "system", action: "login.demo_blocked_production",
      entityType: "auth", entityId: acct.id, details: { accountType } });
    return { ok: false, error: GENERIC };
  }

  const valid = await verifyPassword(acct.password_hash, password);
  if (!valid) {
    const failed = await recordFailedLogin(accountType, acct.id);
    const locked = await applyLockoutIfExceeded(accountType, acct.id, failed);
    await auditLog({ actorType: "system", action: locked ? "login.failed_locked_now"
      : "login.failed", entityType: "auth", entityId: acct.id,
      details: { accountType, failedCount: failed } });
    return { ok: false, error: GENERIC };
  }

  // Second factor: founders with TOTP enabled must present a valid code.
  if (accountType === "founder") {
    const { verifyFounderMfa } = await import("./totp");
    const ok = await verifyFounderMfa(acct.id, acct.full_name, totpCode ?? "");
    if (!ok) {
      await auditLog({ actorType: "system", action: "login.mfa_failed",
        entityType: "auth", entityId: acct.id, details: { accountType } });
      return { ok: false, error: GENERIC };
    }
  }

  await resetFailedLogins(accountType, acct.id);
  const token = await createSession(accountType, acct.id);
  await setSessionCookie(token);
  await auditLog({ actorType: accountType, actorId: acct.id,
    action: "login.success", entityType: "auth", entityId: acct.id,
    details: { accountType, role: acct.role_id } });
  return { ok: true, accountType, accountId: acct.id };
}

/** Reads and validates the session from the cookie. Safe in RSC and actions. */
export async function getSession(): Promise<{
  accountType: "founder" | "member";
  accountId: string;
} | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const { validateSessionReadOnly } = await import("./sessions");
  return validateSessionReadOnly(token);
}

export async function logout(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await revokeSession(token);
    await auditLog({ actorType: "system", action: "logout", entityType: "auth" });
  }
  await clearSessionCookie();
}
