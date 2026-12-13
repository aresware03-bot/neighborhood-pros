import * as OTPAuth from "otpauth";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { sql } from "@/lib/db";
import { env } from "@/lib/env";

/**
 * TOTP MFA for founder accounts.
 * Secrets are encrypted at rest with AES-256-GCM using a key derived from
 * SESSION_SECRET (dev) — production should use a dedicated MFA_ENCRYPTION_KEY.
 * A founder with totp_enabled must supply a valid code at login; without it
 * login fails. Enrollment: generate secret → show QR → confirm one code.
 */

function encryptionKey(): Buffer {
  const material = process.env.MFA_ENCRYPTION_KEY ?? env.SESSION_SECRET;
  return createHash("sha256").update(`np-mfa:${material}`).digest();
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `${iv.toString("base64")}.${cipher.getAuthTag().toString("base64")}.${enc.toString("base64")}`;
}

export function decryptSecret(stored: string): string {
  const [ivB64, tagB64, dataB64] = stored.split(".");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(),
    Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")), decipher.final(),
  ]).toString("utf8");
}

export function generateTotpSecret(): string {
  return new OTPAuth.Secret({ size: 20 }).base32;
}

function totp(secret: string, label: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: "NeighborhoodPros",
    label,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

export function currentCode(secret: string, label: string): string {
  return totp(secret, label).generate();
}

/** Validate a code with ±1 step drift tolerance. Constant-ish via library. */
export function verifyTotp(secret: string, label: string, code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const delta = totp(secret, label).validate({ token: code, window: 1 });
  return delta !== null;
}

export function provisionUri(secret: string, label: string): string {
  return totp(secret, label).toString();
}

// ---------- DB helpers (SECURITY DEFINER-free: server-side only tables) ----------

export async function storeTotpSecret(accountId: string, secret: string): Promise<void> {
  await sql`UPDATE founder_accounts SET totp_secret = ${encryptSecret(secret)},
    totp_enabled = false WHERE id = ${accountId}`;
}

export async function enableTotp(accountId: string): Promise<void> {
  await sql`UPDATE founder_accounts SET totp_enabled = true WHERE id = ${accountId}`;
}

export async function getFounderMfa(accountId: string): Promise<{
  totpEnabled: boolean; secret: string | null;
}> {
  const rows = await sql`SELECT totp_enabled, totp_secret
    FROM founder_accounts WHERE id = ${accountId}`;
  const r = rows[0];
  return {
    totpEnabled: r?.totp_enabled ?? false,
    secret: r?.totp_secret ? decryptSecret(r.totp_secret) : null,
  };
}

/** Second factor check during login. Account id + code. */
export async function verifyFounderMfa(
  accountId: string, label: string, code: string,
): Promise<boolean> {
  const mfa = await getFounderMfa(accountId);
  if (!mfa.totpEnabled || !mfa.secret) return true; // not enrolled yet (pre-launch)
  return verifyTotp(mfa.secret, label, code);
}
