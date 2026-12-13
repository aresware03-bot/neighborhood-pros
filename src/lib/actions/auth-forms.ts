"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { login, logout } from "@/lib/auth/login";
import { issuePasswordReset, consumePasswordReset, setPassword,
  rateLimit } from "@/lib/auth/sessions";
import { auditLog } from "@/lib/auth/audit";
import { headers } from "next/headers";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(1).max(200),
  totpCode: z.string().regex(/^\d{6}$/).optional().or(z.literal("")),
});

export type LoginState = { error?: string };

async function ipBucket(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown-ip";
}

export async function adminLoginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    totpCode: formData.get("totpCode") ?? "",
  });
  if (!parsed.success) return { error: "Invalid email or password." };

  const result = await login(
    "founder", parsed.data.email, parsed.data.password, await ipBucket(),
    parsed.data.totpCode || undefined);
  if (!result.ok) return { error: result.error };
  redirect("/admin/dashboard");
}

export async function logoutAction(): Promise<void> {
  await logout();
  redirect("/admin/login");
}

export type ResetState = { message?: string; error?: string; done?: boolean };

/**
 * Password reset request. Enumeration-safe: always the same response.
 * Since no email provider is configured, the founder record's reset link is
 * NOT emailed; an authorized person must deliver it out-of-band. We log the
 * issuance (never the token itself).
 */
export async function requestPasswordResetAction(
  _prev: ResetState,
  formData: FormData,
): Promise<ResetState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { message: "If that address is registered, a reset link has been issued." };
  }
  const rl = await rateLimit(`reset:${await ipBucket()}`, 3);
  if (!rl.allowed) {
    return { message: "If that address is registered, a reset link has been issued." };
  }

  const fn = formData.get("accountType") === "member"
    ? "auth_lookup_member_json" : "auth_lookup_founder_json";
  const { sql } = await import("@/lib/db");
  const rows = await sql`SELECT ${sql(fn)}(${email}) AS acct`;
  const acct = rows[0]?.acct;
  if (acct?.is_active) {
    const token = await issuePasswordReset(
      formData.get("accountType") === "member" ? "member" : "founder", acct.id);
    await auditLog({ actorType: "system", action: "password_reset.issued",
      entityType: "auth", entityId: acct.id });
    // No email provider: return the link ONLY to this already-authenticated
    // flow is NOT safe publicly — so we don't display it. Dev aid only:
    if (process.env.DEMO_MODE === "true") {
      return { message: "Dev mode: reset link issued (check server log).", error: undefined };
    }
    console.log(`[reset] token issued for account ${acct.id} (token NOT logged)`);
  }
  return { message: "If that address is registered, a reset link has been issued." };
}

const newPasswordSchema = z.object({
  token: z.string().min(20).max(120),
  password: z.string().min(12).max(200),
});

export async function performPasswordResetAction(
  _prev: ResetState,
  formData: FormData,
): Promise<ResetState> {
  const parsed = newPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: "Password must be at least 12 characters." };
  }
  const consumed = await consumePasswordReset(parsed.data.token);
  if (!consumed) {
    return { error: "This reset link is invalid or has expired." };
  }
  await setPassword(consumed.accountType, consumed.accountId, parsed.data.password);
  await auditLog({ actorType: consumed.accountType, actorId: consumed.accountId,
    action: "password_reset.completed", entityType: "auth",
    entityId: consumed.accountId });
  return { done: true, message: "Password updated. You can sign in now." };
}
