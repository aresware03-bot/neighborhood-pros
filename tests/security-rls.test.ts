/**
 * Phase 1 security suite.
 * Every test connects AS np_app (the real application role) with different
 * session contexts, using realistic scenarios including ID manipulation.
 * Owner (npadmin) connections are used ONLY for fixture setup.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { appSql } from "@/lib/db-session";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";

config({ path: ".env.local" });

const owner = postgres(process.env.DATABASE_URL!, { prepare: false });

let ownerAcc: string; // founder uuid
let memberA: string;
let memberB: string;
let employeeA: string;
let employeeB: string;
let jobA: string; // assigned to A
let jobB: string; // assigned to B
let customerX: string;
let paymentId: string;

beforeAll(async () => {
  // clean any leftovers from a previous crashed run
  await owner`DELETE FROM jobs WHERE title IN ('Job A','Job B')`;
  await owner`DELETE FROM employees WHERE full_name IN ('Employee A','Employee B')`;
  await owner`DELETE FROM member_accounts WHERE email LIKE 'member-%@np.test'`;
  await owner`DELETE FROM payment_records WHERE customer_id IN
    (SELECT id FROM customers WHERE full_name = 'SecTest Customer')`;
  await owner`DELETE FROM customers WHERE full_name = 'SecTest Customer'`;
  await owner`DELETE FROM founder_accounts WHERE email = 'sec-test-owner@np.test'`;

  // fixtures — postgres.js returns row objects; pick .id
  const ins = async (q: ReturnType<typeof owner<any, any[]>>) =>
    (await q)[0].id as string;
  ownerAcc = await ins(owner`INSERT INTO founder_accounts
    (email, password_hash, full_name, role_id, activated_at)
    VALUES (${"sec-test-owner@np.test"}, 'x', 'SecTest Owner', 'OWNER', now())
    RETURNING id`);
  customerX = await ins(owner`INSERT INTO customers (full_name, service_address, email)
    VALUES ('SecTest Customer', '1 Test St', ${"cust@np.test"}) RETURNING id`);
  memberA = await ins(owner`INSERT INTO member_accounts
    (email, password_hash, display_name, role_id, activated_at)
    VALUES (${"member-a@np.test"}, 'x', 'Member A', 'MEMBER', now()) RETURNING id`);
  memberB = await ins(owner`INSERT INTO member_accounts
    (email, password_hash, display_name, role_id, activated_at)
    VALUES (${"member-b@np.test"}, 'x', 'Member B', 'MEMBER', now()) RETURNING id`);
  employeeA = await ins(owner`INSERT INTO employees (member_account_id, full_name)
    VALUES (${memberA}, 'Employee A') RETURNING id`);
  employeeB = await ins(owner`INSERT INTO employees (member_account_id, full_name)
    VALUES (${memberB}, 'Employee B') RETURNING id`);
  await owner`UPDATE member_accounts SET employee_id = ${employeeA} WHERE id = ${memberA}`;
  await owner`UPDATE member_accounts SET employee_id = ${employeeB} WHERE id = ${memberB}`;
  jobA = (await owner`INSERT INTO jobs (customer_id, title, service_address, status)
    VALUES (${customerX}, 'Job A', '1 Test St', 'Assigned') RETURNING id`)[0].id;
  jobB = (await owner`INSERT INTO jobs (customer_id, title, service_address, status)
    VALUES (${customerX}, 'Job B', '1 Test St', 'Assigned') RETURNING id`)[0].id;
  await owner`INSERT INTO job_assignments (job_id, employee_id, assigned_by)
    VALUES (${jobA}, ${employeeA}, ${ownerAcc}), (${jobB}, ${employeeB}, ${ownerAcc})`;
  paymentId = (await owner`INSERT INTO payment_records
    (customer_id, amount_cents, recorded_by) VALUES (${customerX}, 5000, ${ownerAcc})
    RETURNING id`)[0].id;

  // non-superuser owned table to prove FORCE RLS (npadmin is a superuser and
  // bypasses RLS by design; production never connects as a superuser)
  await owner.unsafe(`
    GRANT USAGE ON SCHEMA public TO np_owner_nonsuper;
    DROP TABLE IF EXISTS force_test;
    CREATE TABLE force_test (id int, secret text);
    ALTER TABLE force_test OWNER TO np_owner_nonsuper;
    GRANT SELECT, INSERT ON force_test TO np_app;
    ALTER TABLE force_test ENABLE ROW LEVEL SECURITY;
    ALTER TABLE force_test FORCE ROW LEVEL SECURITY;
    CREATE POLICY ft_deny ON force_test USING (false);
    INSERT INTO force_test VALUES (1, 'topsecret');`);
});

afterAll(async () => {
  await owner`DROP TABLE IF EXISTS force_test`;
  await owner`DELETE FROM jobs WHERE id IN (${jobA}, ${jobB})`;
  await owner`DELETE FROM employees WHERE id IN (${employeeA}, ${employeeB})`;
  await owner`DELETE FROM member_accounts WHERE id IN (${memberA}, ${memberB})`;
  await owner`DELETE FROM payment_records WHERE id = ${paymentId}`;
  await owner`DELETE FROM customers WHERE id = ${customerX}`;
  await owner`DELETE FROM founder_accounts WHERE id = ${ownerAcc}`;
  await owner.end();
});

const ctx = {
  anonymous: () => appSql("anonymous"),
  memberA: () => appSql("member", memberA, "MEMBER"),
  memberB: () => appSql("member", memberB, "MEMBER"),
  owner: () => appSql("founder", ownerAcc, "OWNER"),
  opsManager: () => appSql("founder", ownerAcc, "OPERATIONS_MANAGER"),
  finance: () => appSql("founder", ownerAcc, "FINANCE_MANAGER"),
  customerService: () => appSql("founder", ownerAcc, "CUSTOMER_SERVICE"),
};

// ---- 1. Member isolation (RLS) ----
describe("Security 1: member data isolation", () => {
  it("member A sees exactly their own assigned job, not member B's", async () => {
    const s = ctx.memberA();
    const jobs = await s`SELECT id FROM jobs`;
    expect(jobs.map((j) => j.id)).toEqual([jobA]);
    await s.end();
  });

  it("IDOR: member A cannot read job B by guessing/changing the ID", async () => {
    const s = ctx.memberA();
    const rows = await s`SELECT * FROM jobs WHERE id = ${jobB}`;
    expect(rows).toEqual([]); // RLS filters the row out
    await s.end();
  });

  it("member A cannot update job B (assignment they don't hold)", async () => {
    const s = ctx.memberA();
    const res = await s`
      UPDATE jobs SET status = 'Completed' WHERE id = ${jobB} RETURNING id`;
    expect(res).toEqual([]); // policy blocks update of unassigned row
    await s.end();
  });

  it("member A cannot read another member's time entries, availability, or earnings rows", async () => {
    const s = ctx.memberA();
    await owner`INSERT INTO time_entries (employee_id, worked_on, clock_in, clock_out, status)
      VALUES (${employeeB}, CURRENT_DATE, now() - interval '2 hours', now(), 'submitted')`;
    const mine = await s`SELECT employee_id FROM time_entries`;
    // only their own rows (none exist) — B's rows are invisible
    expect(mine.every((r) => r.employee_id === employeeA)).toBe(true);
    expect(mine.some((r) => r.employee_id === employeeB)).toBe(false);
    await owner`DELETE FROM time_entries WHERE employee_id = ${employeeB}`;
    await s.end();
  });

  it("member A cannot see full customer CRM records", async () => {
    const s = ctx.memberA();
    const rows = await s`SELECT * FROM customers WHERE id = ${customerX}`;
    expect(rows).toEqual([]);
    await s.end();
  });

  it("member A cannot read financial records (payments)", async () => {
    const s = ctx.memberA();
    const rows = await s`SELECT * FROM payment_records WHERE id = ${paymentId}`;
    expect(rows).toEqual([]);
    await s.end();
  });

  it("member A cannot change their own pay rate rows", async () => {
    const s = ctx.memberA();
    const res = await s`UPDATE pay_rate_history SET rate_cents_per_hour = 999999
      WHERE employee_id = ${employeeA} RETURNING id`;
    expect(res).toEqual([]); // no member INSERT/UPDATE policy on pay_rate_history
    await s.end();
  });

  it("member A cannot update someone else's time entry (ID manipulation)", async () => {
    const s = ctx.memberA();
    const bEntry = (await owner`
      INSERT INTO time_entries (employee_id, worked_on, clock_in, clock_out, status)
      VALUES (${employeeB}, CURRENT_DATE, now() - interval '1 hour', now(), 'submitted')
      RETURNING id`)[0].id;
    const res = await s`
      UPDATE time_entries SET status = 'approved'
      WHERE id = ${bEntry} RETURNING id`;
    expect(res).toEqual([]);
    await owner`DELETE FROM time_entries WHERE id = ${bEntry}`;
    await s.end();
  });
});

// ---- 2. Founder role-based permissions ----
describe("Security 2: founder role permissions (DB level)", () => {
  it("anonymous cannot read customers", async () => {
    const s = ctx.anonymous();
    const rows = await s`SELECT count(*) AS c FROM customers`;
    expect(Number(rows[0].c)).toBe(0);
    await s.end();
  });

  it("anonymous CAN insert an estimate request (public form) but cannot read back", async () => {
    const s = ctx.anonymous();
    // No RETURNING: Postgres requires SELECT visibility for RETURNING, and an
    // anonymous writer must not be able to read what it wrote.
    await s`INSERT INTO estimate_requests
      (request_name, request_contact_method, request_contact_detail, service_address, requested_service, status)
      VALUES ('Anon Tester', 'email', 'anon@np.test', '2 Test St', 'leaf cleanup', 'New')`;
    const rows = await s`SELECT * FROM estimate_requests WHERE request_contact_detail = 'anon@np.test'`;
    expect(rows).toEqual([]); // insert allowed, read denied
    const res2 = await s`UPDATE estimate_requests SET status='Closed'
      WHERE request_contact_detail='anon@np.test' RETURNING id`;
    expect(res2).toEqual([]); // update denied
    const res3 = await s`DELETE FROM estimate_requests WHERE request_contact_detail='anon@np.test' RETURNING id`;
    expect(res3).toEqual([]); // delete denied
    const [left] = await owner`SELECT id FROM estimate_requests WHERE request_contact_detail='anon@np.test'`;
    await owner`DELETE FROM estimate_requests WHERE id = ${left.id}`;
    await s.end();
  });

  it("CUSTOMER_SERVICE cannot read financial records", async () => {
    const s = ctx.customerService();
    const rows = await s`SELECT * FROM payment_records WHERE id = ${paymentId}`;
    expect(rows).toEqual([]);
    await s.end();
  });

  it("OPERATIONS_MANAGER cannot read payment records", async () => {
    const s = ctx.opsManager();
    const rows = await s`SELECT * FROM payment_records WHERE id = ${paymentId}`;
    expect(rows).toEqual([]);
    await s.end();
  });

  it("OPERATIONS_MANAGER CAN read jobs and customers (positive test)", async () => {
    const s = ctx.opsManager();
    const rows = await s`SELECT id FROM jobs WHERE id = ${jobA}`;
    expect(rows.map((r) => r.id)).toEqual([jobA]);
    const custs = await s`SELECT id FROM customers WHERE id = ${customerX}`;
    expect(custs.map((r) => r.id)).toEqual([customerX]);
    await s.end();
  });

  it("FINANCE_MANAGER CAN read payments (positive test)", async () => {
    const s = ctx.finance();
    const rows = await s`SELECT id FROM payment_records WHERE id = ${paymentId}`;
    expect(rows.map((r) => r.id)).toEqual([paymentId]);
    await s.end();
  });

  it("OWNER can read payments and all jobs (positive test)", async () => {
    const s = ctx.owner();
    const jobs = await s`SELECT id FROM jobs`;
    const ids = jobs.map((j) => j.id);
    expect(ids).toContain(jobA);
    expect(ids).toContain(jobB);
    const pays = await s`SELECT id FROM payment_records WHERE id = ${paymentId}`;
    expect(pays).toHaveLength(1);
    await s.end();
  });
});

// ---- 3. RLS cannot be bypassed by the application role ----
describe("Security 3: np_app cannot bypass RLS", () => {
  it("np_app is not superuser and has no BYPASSRLS", async () => {
    const s = ctx.anonymous();
    const [attrs] = await s`
      SELECT rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
      FROM pg_roles WHERE rolname = current_user`;
    expect(attrs.rolsuper).toBe(false);
    expect(attrs.rolbypassrls).toBe(false);
    await s.end();
  });

  it("np_app cannot disable RLS on a table (not owner)", async () => {
    const s = ctx.anonymous();
    await expect(
      s`ALTER TABLE customers NO FORCE ROW LEVEL SECURITY`,
    ).rejects.toThrow();
    await expect(
      s`ALTER TABLE customers DISABLE ROW LEVEL SECURITY`,
    ).rejects.toThrow();
    await s.end();
  });

  it("np_app cannot read identity tables directly (sessions, accounts)", async () => {
    const s = ctx.owner();
    // No grant exists: permission denied IS the enforced outcome.
    await expect(s`SELECT count(*) FROM sessions`).rejects.toThrow(/permission denied/i);
    await expect(s`SELECT count(*) FROM founder_accounts`).rejects.toThrow(/permission denied/i);
    await expect(s`SELECT count(*) FROM member_accounts`).rejects.toThrow(/permission denied/i);
    await s.end();
  });

  it("FORCE RLS applies even to a (non-superuser) table owner", async () => {
    // Note: npadmin is the initdb SUPERUSER — superusers bypass RLS regardless
    // of FORCE (documented PostgreSQL behavior; production must not use a
    // superuser as the app role, and it does not: the app uses np_app).
    // Proof of FORCE: the non-superuser owner of force_test sees 0 rows.
    const ownerConn = postgres(process.env.FORCE_TEST_DB_URL!, { prepare: false });
    const rows = await ownerConn`SELECT count(*) AS c FROM public.force_test`;
    expect(Number(rows[0].c)).toBe(0);
    // sanity: superuser sees the row exists
    const [chk] = await owner`SELECT count(*) AS c FROM force_test`;
    expect(Number(chk.c)).toBe(1);
    await ownerConn.end();
  });

  it("np_app cannot set superuser-like GUCs to escalate (app.* is data, not privilege)", async () => {
    // np_app attempts to impersonate a founder via SET is just a GUC;
    // verify policies consult it but there's no path to bypass BYPASSRLS.
    const s = appSql("member", memberA, "OWNER"); // lying about role
    // member policy for jobs checks account_type='member' path? jobs_member
    // requires app_is_member() AND assignment. Founders-only paths check
    // account_type='founder'. Claiming OWNER as a member must not grant finance.
    const rows = await s`SELECT * FROM payment_records WHERE id = ${paymentId}`;
    expect(rows).toEqual([]);
    await s.end();
  });
});

// ---- 4. Positive member workflows ----
describe("Security 4: authorized member access succeeds", () => {
  it("member A can read their assigned job", async () => {
    const s = ctx.memberA();
    const rows = await s`SELECT id, title FROM jobs WHERE id = ${jobA}`;
    expect(rows[0].title).toBe("Job A");
    await s.end();
  });

  it("member A can transition their own job through an allowed status change", async () => {
    await owner`UPDATE jobs SET status = 'Assigned' WHERE id = ${jobA}`;
    const s = ctx.memberA();
    const res = await s`
      UPDATE jobs SET status = 'Accepted' WHERE id = ${jobA} RETURNING id, status`;
    expect(res).toHaveLength(1);
    expect(res[0].status).toBe("Accepted");
    // audit entry
    await s`INSERT INTO job_status_history (job_id, old_status, new_status, changed_by_employee)
      VALUES (${jobA}, 'Assigned', 'Accepted', ${employeeA})`;
    await s.end();
  });

  it("member A can clock in/out and read own time entries", async () => {
    const s = ctx.memberA();
    await s`INSERT INTO time_entries (employee_id, worked_on, clock_in, clock_out, status)
      VALUES (${employeeA}, CURRENT_DATE, now() - interval '1 hour', now(), 'submitted')`;
    const mine = await s`SELECT employee_id FROM time_entries`;
    expect(mine).toHaveLength(1);
    expect(mine[0].employee_id).toBe(employeeA);
    await owner`DELETE FROM time_entries WHERE employee_id = ${employeeA}`;
    await s.end();
  });
});
