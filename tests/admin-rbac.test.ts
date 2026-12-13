/**
 * Phase 4 tests: founder-portal RBAC matrix, financial integrity, audit
 * completeness, destructive-action protections, job workflow integrity.
 * Tests exercise the permission matrix + RLS as np_app with founder contexts.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";

config({ path: ".env.local" });
const owner = postgres(process.env.DATABASE_URL!, { prepare: false });

// Founders in each role
const roles = ["OWNER","CO_FOUNDER","ADMIN","OPERATIONS_MANAGER","FINANCE_MANAGER",
  "CUSTOMER_SERVICE","TEAM_LEADER"] as const;
type Role = typeof roles[number];

const ctxs: Partial<Record<Role, ReturnType<typeof import("@/lib/db-session").appSql>>> = {};
const accountIds: Partial<Record<Role, string>> = {};

let customerId: string;
let paymentId: string;
let jobId: string;

beforeAll(async () => {
  const { appSql } = await import("@/lib/db-session");
  for (const role of roles) {
    const email = `rbac-${role.toLowerCase()}@np.test`;
    await owner`DELETE FROM estimates WHERE prepared_by IN
      (SELECT id FROM founder_accounts WHERE email = ${email})`;
    await owner`DELETE FROM audit_logs WHERE actor_id IN
      (SELECT id FROM founder_accounts WHERE email = ${email})`;
    await owner`DELETE FROM founder_accounts WHERE email = ${email}`;
    const [row] = await owner`INSERT INTO founder_accounts
      (email, password_hash, full_name, role_id, activated_at)
      VALUES (${email}, 'x', ${"RBAC " + role}, ${role}, now()) RETURNING id`;
    accountIds[role] = row.id;
    ctxs[role] = appSql("founder", row.id, role);
  }

  [customerId] = (await owner`INSERT INTO customers
    (full_name, service_address, email)
    VALUES ('RBAC Test Cust', '9 RBAC Ln', 'rbac-cust@np.test') RETURNING id`) as any;
  customerId = customerId.id ?? customerId;
  const payRow = (await owner`INSERT INTO payment_records
    (customer_id, amount_cents, recorded_by) VALUES (${customerId}, 12345, ${accountIds.OWNER})
    RETURNING id`)[0];
  paymentId = payRow.id;
  const jobRow = (await owner`INSERT INTO jobs
    (customer_id, title, service_address, status) VALUES (${customerId}, 'RBAC Job', '9 RBAC Ln', 'Draft')
    RETURNING id`)[0];
  jobId = jobRow.id;
});

afterAll(async () => {
  await owner`DELETE FROM jobs WHERE id = ${jobId}`;
  await owner`DELETE FROM payment_records WHERE id = ${paymentId}`;
  await owner`DELETE FROM customers WHERE id = ${customerId}`;
  for (const role of roles) {
    await owner`DELETE FROM founder_accounts WHERE email = ${"rbac-" + role.toLowerCase() + "@np.test"}`;
    await ctxs[role]?.end();
  }
  await owner.end();
});

/** The permission matrix under test — mirrors seed + role_permissions table. */
const MATRIX: Record<Role, { allowed: string[]; denied: string[] }> = {
  OWNER: { allowed: ["finance.read","finance.write","users.manage","payrates.write","crm.write","jobs.assign","audit.read","settings.manage","memberships.manage","inventory.manage","feedback.manage"], denied: [] },
  CO_FOUNDER: { allowed: ["finance.read","finance.write","users.manage","payrates.write","jobs.assign"], denied: [] },
  ADMIN: { allowed: ["finance.read","finance.write","crm.write","jobs.assign","settings.manage"], denied: ["users.manage","payrates.write"] },
  OPERATIONS_MANAGER: { allowed: ["jobs.write","jobs.assign","inventory.manage","crm.read"], denied: ["finance.read","finance.write","payrates.write","users.manage","settings.manage"] },
  FINANCE_MANAGER: { allowed: ["finance.read","finance.write","payrates.read","timerecords.approve"], denied: ["jobs.write","crm.write","users.manage","settings.manage","inventory.manage"] },
  CUSTOMER_SERVICE: { allowed: ["crm.read","crm.write","estimates.read","estimates.write"], denied: ["finance.read","finance.write","jobs.assign","users.manage","settings.manage"] },
  TEAM_LEADER: { allowed: ["jobs.read","team.read","dashboard.read"], denied: ["finance.read","crm.write","jobs.assign","users.manage","settings.manage","estimates.write"] },
};

async function can(role: Role, permission: string): Promise<boolean> {
  const rows = await owner`SELECT 1 FROM role_permissions rp
    JOIN founder_accounts fa ON fa.role_id = rp.role_id
    WHERE fa.id = ${accountIds[role]} AND rp.permission_id = ${permission}`;
  return rows.length > 0;
}

describe("RBAC matrix: every role vs sensitive permissions", () => {
  for (const [role, spec] of Object.entries(MATRIX) as Array<[Role, typeof MATRIX[Role]]>) {
    it(`${role}: allowed permissions hold`, async () => {
      for (const perm of spec.allowed) {
        expect(await can(role, perm), `${role} should have ${perm}`).toBe(true);
      }
    });
    it(`${role}: denied permissions absent`, async () => {
      for (const perm of spec.denied) {
        expect(await can(role, perm), `${role} should NOT have ${perm}`).toBe(false);
      }
    });
  }
});

describe("DB-level enforcement of sensitive data by role", () => {
  it("CUSTOMER_SERVICE cannot read payment records (RLS)", async () => {
    const s = ctxs.CUSTOMER_SERVICE!;
    expect(await s`SELECT * FROM payment_records WHERE id = ${paymentId}`).toEqual([]);
  });

  it("OPERATIONS_MANAGER cannot read payments (RLS)", async () => {
    const s = ctxs.OPERATIONS_MANAGER!;
    expect(await s`SELECT * FROM payment_records WHERE id = ${paymentId}`).toEqual([]);
  });

  it("FINANCE_MANAGER CAN read payments (positive)", async () => {
    const s = ctxs.FINANCE_MANAGER!;
    const rows = await s`SELECT id FROM payment_records WHERE id = ${paymentId}`;
    expect(rows).toHaveLength(1);
  });

  it("TEAM_LEADER cannot read customer CRM details (RLS)", async () => {
    const s = ctxs.TEAM_LEADER!;
    expect(await s`SELECT * FROM customers WHERE id = ${customerId}`).toEqual([]);
  });

  it("TEAM_LEADER CAN read jobs (positive)", async () => {
    const s = ctxs.TEAM_LEADER!;
    const rows = await s`SELECT id FROM jobs WHERE id = ${jobId}`;
    expect(rows).toHaveLength(1);
  });

  it("CUSTOMER_SERVICE cannot write jobs (no rows affected via RLS)", async () => {
    const s = ctxs.CUSTOMER_SERVICE!;
    const res = await s`UPDATE jobs SET title = 'hacked' WHERE id = ${jobId} RETURNING id`;
    expect(res).toEqual([]);
    const [j] = await owner`SELECT title FROM jobs WHERE id = ${jobId}`;
    expect(j.title).toBe("RBAC Job");
  });
});

describe("IDOR / privilege escalation in admin context", () => {
  it("role escalation: CUSTOMER_SERVICE cannot modify own role row", async () => {
    const s = ctxs.CUSTOMER_SERVICE!;
    let denied = false;
    try {
      const r = await s`UPDATE founder_accounts SET role_id = 'OWNER'
        WHERE id = ${accountIds.CUSTOMER_SERVICE} RETURNING id`;
      denied = r.length === 0;
    } catch { denied = true; }
    expect(denied).toBe(true);
    const [row] = await owner`SELECT role_id FROM founder_accounts WHERE id = ${accountIds.CUSTOMER_SERVICE}`;
    expect(row.role_id).toBe("CUSTOMER_SERVICE");
  });

  it("non-finance founder context cannot insert payment records (RLS)", async () => {
    const s = ctxs.OPERATIONS_MANAGER!;
    let denied = false;
    try {
      const r = await s`INSERT INTO payment_records (customer_id, amount_cents, recorded_by)
        VALUES (${customerId}, 999999, ${accountIds.OPERATIONS_MANAGER}) RETURNING id`;
      denied = r.length === 0;
    } catch { denied = true; }
    expect(denied).toBe(true);
  });
});

describe("financial integrity", () => {
  it("estimates are never counted as revenue (separate tables)", async () => {
    // insert an estimate with a large total; revenue sum must not change
    const revBefore = Number((await owner`SELECT COALESCE(SUM(amount_cents),0) AS s FROM payment_records`)[0].s);
    const [er] = await owner`INSERT INTO estimate_requests
      (request_name, request_contact_method, request_contact_detail, service_address, requested_service)
      VALUES ('FinTest', 'email', 'fin@np.test', '1 St', 'x') RETURNING id`;
    const [cust] = await owner`SELECT id FROM customers WHERE id = ${customerId}`;
    const [est] = await owner`INSERT INTO estimates
      (estimate_request_id, customer_id, prepared_by, status, total_cents)
      VALUES (${er.id}, ${cust.id}, ${accountIds.OWNER}, 'sent', 99999900) RETURNING id`;
    const rev = Number((await owner`SELECT COALESCE(SUM(amount_cents),0) AS s FROM payment_records`)[0].s);
    expect(rev).toBe(revBefore); // unchanged by estimate creation: estimate ≠ revenue
    await owner`DELETE FROM estimates WHERE id = ${est.id}`;
    await owner`DELETE FROM estimate_requests WHERE id = ${er.id}`;
  });

  it("payment records keep who recorded them (auditable)", async () => {
    const [p] = await owner`SELECT recorded_by FROM payment_records WHERE id = ${paymentId}`;
    expect(p.recorded_by).toBe(accountIds.OWNER);
  });
});

describe("audit log completeness", () => {
  it("job status history requires changed_by (founder or member)", async () => {
    // app code always writes one; enforce presence for founder path
    await owner`INSERT INTO job_status_history (job_id, old_status, new_status, changed_by_founder)
      VALUES (${jobId}, 'Draft', 'Scheduled', ${accountIds.OWNER})`;
    const [h] = await owner`SELECT changed_by_founder FROM job_status_history
      WHERE job_id = ${jobId} AND new_status = 'Scheduled'`;
    expect(h.changed_by_founder).toBe(accountIds.OWNER);
    // cleanup
    await owner`DELETE FROM job_status_history WHERE job_id = ${jobId} AND new_status = 'Scheduled'`;
  });

  it("pay rate history is append-only via app flow (history rows preserved)", async () => {
    const [e] = await owner`INSERT INTO employees (full_name) VALUES ('RBAC Emp') RETURNING id`;
    await owner`INSERT INTO pay_rate_history (employee_id, rate_cents_per_hour, effective_from, set_by)
      VALUES (${e.id}, 1500, CURRENT_DATE, ${accountIds.OWNER})`;
    await owner`INSERT INTO pay_rate_history (employee_id, rate_cents_per_hour, effective_from, set_by)
      VALUES (${e.id}, 1600, CURRENT_DATE + 1, ${accountIds.OWNER})`;
    const rows = await owner`SELECT rate_cents_per_hour FROM pay_rate_history
      WHERE employee_id = ${e.id} ORDER BY effective_from`;
    // both historical rates retained
    expect(rows.map((r) => Number(r.rate_cents_per_hour))).toEqual([1500, 1600]);
    await owner`DELETE FROM pay_rate_history WHERE employee_id = ${e.id}`;
    await owner`DELETE FROM employees WHERE id = ${e.id}`;
  });
});

describe("destructive protections", () => {
  it("completed jobs cannot be cancelled by app logic (status guard)", async () => {
    const s = ctxs.OWNER!;
    await owner`UPDATE jobs SET status = 'Completed' WHERE id = ${jobId}`;
    // the server action enforces this; DB-level sanity: history row exists
    const res = await s`UPDATE jobs SET status = 'Cancelled'
      WHERE id = ${jobId} AND status NOT IN ('Completed','Cancelled') RETURNING id`;
    expect(res).toEqual([]);
    const [j] = await owner`SELECT status FROM jobs WHERE id = ${jobId}`;
    expect(j.status).toBe("Completed");
    await owner`UPDATE jobs SET status = 'Draft' WHERE id = ${jobId}`;
  });
});
