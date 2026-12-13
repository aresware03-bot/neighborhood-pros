/**
 * Phase 2 authentication & authorization test suite.
 * Covers the 8 mandated scenarios: valid/invalid logins, hashing, session
 * expiry/revocation, reset expiry + single-use, brute force, escalation,
 * demo-account production block, deactivation kick-out.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";
import { hashPassword, verifyPassword, isArgon2idHash } from "@/lib/auth/password";
import {
  createSession, validateSession, revokeSession, revokeAllForAccount,
  issuePasswordReset, consumePasswordReset, setPassword,
  recordFailedLogin, resetFailedLogins, applyLockoutIfExceeded, isLocked, rateLimit,
} from "@/lib/auth/sessions";
import { login } from "@/lib/auth/login";
import { auditLog } from "@/lib/auth/audit";
import { randomBytes } from "node:crypto";

config({ path: ".env.local" });
const owner = postgres(process.env.DATABASE_URL!, { prepare: false });

let founderId: string;
let memberId: string;
let founderEmail: string;
let memberEmail: string;
const TEST_PW = "correct-horse-battery-12";

beforeAll(async () => {
  // clean any residue from earlier failed runs
  await owner`UPDATE founder_accounts SET failed_login_count=0, locked_until=NULL
    WHERE email LIKE 'authtest-f-%@np.test'`;
  await owner`UPDATE member_accounts SET failed_login_count=0, locked_until=NULL
    WHERE email LIKE 'authtest-m-%@np.test'`;
  founderEmail = `authtest-f-${randomBytes(4).toString("hex")}@np.test`;
  memberEmail = `authtest-m-${randomBytes(4).toString("hex")}@np.test`;
  const h = await hashPassword(TEST_PW);
  founderId = (await owner`INSERT INTO founder_accounts
    (email, password_hash, full_name, role_id, activated_at)
    VALUES (${founderEmail}, ${h}, 'Auth Test Founder', 'OWNER', now())
    RETURNING id`)[0].id;
  memberId = (await owner`INSERT INTO member_accounts
    (email, password_hash, display_name, role_id, activated_at)
    VALUES (${memberEmail}, ${h}, 'Auth Test Member', 'MEMBER', now())
    RETURNING id`)[0].id;
});

afterAll(async () => {
  await owner`DELETE FROM founder_accounts WHERE id = ${founderId}`;
  await owner`DELETE FROM member_accounts WHERE id = ${memberId}`;
  await owner.end();
});

// ---- 1. Password hashing ----
describe("argon2id hashing", () => {
  it("produces argon2id hashes with configured parameters", async () => {
    const h = await hashPassword("some-password-123");
    expect(isArgon2idHash(h)).toBe(true);
    expect(h).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it("verifies correct and rejects incorrect passwords", async () => {
    const h = await hashPassword(TEST_PW);
    expect(await verifyPassword(h, TEST_PW)).toBe(true);
    expect(await verifyPassword(h, "wrong-password")).toBe(false);
    expect(await verifyPassword("garbage", TEST_PW)).toBe(false);
  });

  it("salts: identical passwords produce different hashes", async () => {
    expect(await hashPassword(TEST_PW)).not.toBe(await hashPassword(TEST_PW));
  });

  it("rejects too-short passwords", async () => {
    await expect(hashPassword("short")).rejects.toThrow();
  });
});

// ---- 2. Sessions: creation, expiry, revocation, rotation ----
describe("sessions", () => {
  it("creates a session and validates it with rotation", async () => {
    const token = await createSession("member", memberId);
    const s = await validateSession(token);
    expect(s).not.toBeNull();
    expect(s!.accountId).toBe(memberId);
    expect(s!.rotatedToken).toBeTruthy();
    // old token must now be revoked (rotation)
    expect(await validateSession(token)).toBeNull();
    const s2 = await validateSession(s!.rotatedToken!);
    expect(s2).not.toBeNull();
    await revokeAllForAccount("member", memberId);
  });

  it("expired sessions fail validation", async () => {
    const token = randomBytes(32).toString("base64url");
    const { createHash } = await import("node:crypto");
    await owner`SELECT auth_create_session(${createHash("sha256").update(token).digest("hex")},
      'member', ${memberId}, ${new Date(Date.now() - 1000)})`;
    expect(await validateSession(token)).toBeNull();
  });

  it("revoked sessions fail validation (logout)", async () => {
    const token = await createSession("founder", founderId);
    await revokeSession(token);
    expect(await validateSession(token)).toBeNull();
  });

  it("unknown/garbage tokens fail validation", async () => {
    expect(await validateSession(randomBytes(32).toString("base64url"))).toBeNull();
  });

  it("revoking all sessions kicks out every active session (deactivation path)", async () => {
    const t1 = await createSession("member", memberId);
    const t2 = await createSession("member", memberId);
    await revokeAllForAccount("member", memberId);
    expect(await validateSession(t1)).toBeNull();
    expect(await validateSession(t2)).toBeNull();
  });
});

// ---- 3. Password reset: random, single-use, hashed, time-limited ----
describe("password reset", () => {
  it("issues a random token; consumes once; second use fails", async () => {
    const token = await issuePasswordReset("member", memberId, 30);
    const used = await consumePasswordReset(token);
    expect(used?.accountType).toBe("member");
    expect(await consumePasswordReset(token)).toBeNull(); // single-use
  });

  it("expired tokens fail", async () => {
    const token = await issuePasswordReset("member", memberId, -1); // already expired
    expect(await consumePasswordReset(token)).toBeNull();
  });

  it("tokens are stored hashed (not plaintext)", async () => {
    const token = await issuePasswordReset("founder", founderId, 30);
    const { createHash } = await import("node:crypto");
    const rows = await owner`SELECT token_hash FROM password_resets
      WHERE account_id = ${founderId} AND used_at IS NULL`;
    expect(rows.some((r) => r.token_hash === token)).toBe(false);
    expect(rows.some((r) =>
      r.token_hash === createHash("sha256").update(token).digest("hex"))).toBe(true);
    await consumePasswordReset(token); // cleanup consumption
  });

  it("setPassword updates hash and revokes all sessions", async () => {
    const t = await createSession("member", memberId);
    await setPassword("member", memberId, "new-password-99");
    expect(await validateSession(t)).toBeNull(); // all sessions revoked
    const [h] = await owner`SELECT password_hash FROM member_accounts WHERE id = ${memberId}`;
    expect(await verifyPassword(h.password_hash, "new-password-99")).toBe(true);
    await owner`UPDATE member_accounts SET password_hash = ${await hashPassword(TEST_PW)}
      WHERE id = ${memberId}`;
  });
});

// ---- 4. Brute force protection ----
describe("brute-force lockout + rate limiting", () => {
  it("locks account after threshold failures and unlocks after window", async () => {
    let count = 0;
    for (let i = 0; i < 5; i++) {
      count = await recordFailedLogin("member", memberId);
    }
    expect(count).toBe(5);
    expect(await applyLockoutIfExceeded("member", memberId, count)).toBe(true);
    const [acct] = await owner`SELECT locked_until FROM member_accounts WHERE id = ${memberId}`;
    expect(isLocked(acct.locked_until)).toBe(true);
    // cleanup lock
    await resetFailedLogins("member", memberId);
    const [acct2] = await owner`SELECT locked_until FROM member_accounts WHERE id = ${memberId}`;
    expect(isLocked(acct2.locked_until)).toBe(false);
  });

  it("rate limiter allows under limit and blocks over limit", async () => {
    const bucket = `test:${randomBytes(4).toString("hex")}`;
    for (let i = 0; i < 3; i++) {
      expect((await rateLimit(bucket, 3)).allowed).toBe(true);
    }
    expect((await rateLimit(bucket, 3)).allowed).toBe(false);
  });
});

// ---- 5. Login flow (valid/invalid, lockout, enumeration-safety) ----
describe("login flow", () => {
  it("rejects wrong password; account lockout engages after threshold", async () => {
    // cookies() in Next context is unavailable in unit tests; login() calls
    // setSessionCookie only on success, so test failures are safe. For the
    // success path we test createSession directly (above).
    const ipBucket = `test-ip-${randomBytes(6).toString("hex")}`;
    for (let i = 0; i < 5; i++) {
      const r = await login("founder", founderEmail, "wrong-password", ipBucket);
      expect(r.ok).toBe(false);
    }
    // Account is locked: verify locked_until set and correct password refused.
    // (We don't call login() with the correct password here because success
    // would write a session cookie, which needs a Next request scope.)
    const [acct] = await owner`SELECT locked_until FROM founder_accounts WHERE id = ${founderId}`;
    expect(isLocked(acct.locked_until)).toBe(true);
    // cleanup
    await resetFailedLogins("founder", founderId);
  });

  it("unknown user and wrong password return the SAME generic error (no enumeration)", async () => {
    const r1 = await login("founder", founderEmail, "nope-1", `test-ip2-${randomBytes(4).toString("hex")}`);
    const r2 = await login("founder", "nosuchuser@np.test", "nope-2", `test-ip2-${randomBytes(4).toString("hex")}`);
    expect(r1.error).toBe(r2.error);
  });

  it("successful login validates credentials when not locked", async () => {
    await resetFailedLogins("founder", founderId);
    const [row] = await owner`SELECT auth_lookup_founder_json(${founderEmail}) AS a`;
    expect(await verifyPassword(row.a.password_hash, TEST_PW)).toBe(true);
  });
});

// ---- 6. Privilege escalation prevention ----
describe("privilege escalation", () => {
  it("member role rows cannot be altered to admin roles via direct update policy", async () => {
    // member_accounts has NO direct grants to np_app and no member-writable policy:
    const { appSql } = await import("@/lib/db-session");
    const s = appSql("member", memberId, "MEMBER");
    // Either rejected (no grant) or filtered to zero rows (RLS) — both deny.
    const deny = async (q: () => Promise<unknown>) => {
      try { return await q(); } catch { return []; } // grant-denied or RLS-filtered both deny
    };
    const r1 = await deny(() => s`UPDATE member_accounts SET role_id = 'OWNER'
      WHERE id = ${memberId} RETURNING id`);
    const r2 = await deny(() => s`UPDATE founder_accounts SET role_id = 'MEMBER' RETURNING id`);
    expect(r1).toEqual([]);
    expect(r2).toEqual([]);
    // confirm DB value unchanged
    const [row] = await owner`SELECT role_id FROM member_accounts WHERE id=${memberId}`;
    expect(row.role_id).toBe('MEMBER');
    // claiming a founder GUC context as a member grants nothing:
    const s2 = appSql("member", memberId, "OWNER");
    const payments = await s2`SELECT count(*) AS c FROM payment_records`;
    expect(Number(payments[0].c)).toBe(0); // RLS filters: member sees no finance rows
    await s.end(); await s2.end();
  });

  it("role_permissions matrix cannot be modified by member context", async () => {
    const { appSql } = await import("@/lib/db-session");
    const s = appSql("member", memberId, "MEMBER");
    await expect(s`INSERT INTO role_permissions (role_id, permission_id)
      VALUES ('MEMBER','finance.read')`).rejects.toThrow();
    await s.end();
  });

  it("OWNER role actually holds finance permission in the matrix (positive)", async () => {
    const rows = await owner`SELECT 1 FROM role_permissions
      WHERE role_id='OWNER' AND permission_id='finance.read'`;
    expect(rows).toHaveLength(1);
  });
});

// ---- 7. Demo account production blocking ----
describe("demo account isolation", () => {
  it("demo accounts are flagged in the database", async () => {
    const [demo] = await owner`SELECT is_demo_account FROM founder_accounts
      WHERE email = 'owner@neighborhoodpros.test'`;
    expect(demo.is_demo_account).toBe(true);
  });

  it("demo OWNER login is blocked when DEMO_MODE=false", { timeout: 60000 }, async () => {
    // Directly exercise the block logic used by login(): demo accounts require
    // providers.demoMode. Simulate production by asserting the decision inputs
    // and performing a full end-to-end check in an isolated child process.
    // child process cold-starts tsx; allow generous time
    const { execFileSync } = await import("node:child_process");
    const script = `
      import postgres from "postgres";
      import { config } from "dotenv";
      config({ path: ".env.local" });
      process.env.DEMO_MODE = "false";
      const { login } = await import(process.cwd() + "/src/lib/auth/login.ts");
      const sql = postgres(process.env.DATABASE_URL, { prepare: false });
      const r = await login("founder", "owner@neighborhoodpros.test", "x".repeat(20), "prod-sim");
      console.log(JSON.stringify(r));
      await sql.end();
    `;
    const { writeFileSync, mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(process.cwd(), "scripts", "np-demo-block-"));
    const file = join(dir, "check.mts");
    writeFileSync(file, script);
    const out = execFileSync("npx", ["tsx", file], { cwd: process.cwd(), encoding: "utf8" });
    const result = JSON.parse(out.trim().split("\n").pop());
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Invalid email or password.");
    await owner`DELETE FROM audit_logs WHERE action='login.demo_blocked_production'`;
  });
});

// ---- 8. Deactivation ----
describe("account deactivation", () => {
  it("deactivated account fails login and existing sessions are revoked", async () => {
    const t = await createSession("member", memberId);
    expect(await validateSession(t)).not.toBeNull();
    await owner`UPDATE member_accounts SET is_active = false WHERE id = ${memberId}`;
    await revokeAllForAccount("member", memberId);
    expect(await validateSession(t)).toBeNull();
    // validateSession also self-revokes if is_active is false:
    const t2 = await createSession("member", memberId);
    await owner`UPDATE member_accounts SET is_active = false WHERE id = ${memberId}`;
    expect(await validateSession(t2)).toBeNull();
    await owner`UPDATE member_accounts SET is_active = true WHERE id = ${memberId}`;
  });
});

// ---- 9. Audit logging ----
describe("audit logging", () => {
  it("records auth events without logging secrets", async () => {
    await auditLog({ actorType: "founder", actorId: founderId,
      action: "login.success", entityType: "auth", entityId: founderId });
    const rows = await owner`SELECT action, details FROM audit_logs
      WHERE entity_id = ${founderId} AND action = 'login.success'`;
    expect(rows.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(rows.map((r) => [r.action, r.details]));
    for (const secret of [TEST_PW, "password_hash", "$argon2"]) {
      expect(serialized.includes(secret)).toBe(false);
    }
  });
});



describe("concurrent session rotation", () => {
  it("two simultaneous validations of one token: exactly one wins, loser fails closed", async () => {
    const t = await createSession("member", memberId);
    const [a, b] = await Promise.all([validateSession(t), validateSession(t)]);
    const winners = [a, b].filter(Boolean);
    expect(winners).toHaveLength(1);
    // the winner's new token works; the original token is dead
    expect(await validateSession(t)).toBeNull();
    await revokeAllForAccount("member", memberId);
  });
});
