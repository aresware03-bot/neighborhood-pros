import { redirect } from "next/navigation";
import { getSession } from "./login";
import { sql } from "@/lib/db";
import { auditLog } from "./audit";

/**
 * Member session guard. Identity is ALWAYS resolved from the session cookie —
 * never from client-supplied IDs. RLS scopes every query to this member.
 */
export async function getMemberContext(): Promise<{
  accountId: string;
  employeeId: string;
  displayName: string;
  roleId: string;
} | null> {
  const session = await getSession();
  if (!session || session.accountType !== "member") return null;

  const rows = await sql`
    SELECT ma.id, ma.display_name, ma.role_id, e.id AS employee_id
    FROM member_accounts ma
    JOIN employees e ON e.member_account_id = ma.id
    WHERE ma.id = ${session.accountId} AND ma.is_active`;
  if (!rows[0]) return null;
  return {
    accountId: rows[0].id,
    employeeId: rows[0].employee_id,
    displayName: rows[0].display_name,
    roleId: rows[0].role_id,
  };
}

export async function requireMemberPage() {
  const ctx = await getMemberContext();
  if (!ctx) redirect("/portal/login");
  return ctx;
}

export class MemberActionError extends Error {}
