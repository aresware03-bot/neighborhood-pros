import { sql } from "@/lib/db";
import { getSession } from "./login";

/**
 * Server-side RBAC. Permission checks hit role_permissions in the DB on every
 * call (cached briefly per process). Never trust client-side role state.
 * Members have their own scoped policies (RLS) — this module is for the
 * founder portal's permission matrix.
 */
export async function getFounderContext(): Promise<{
  accountId: string;
  roleId: string;
  permissions: Set<string>;
} | null> {
  const session = await getSession();
  if (!session || session.accountType !== "founder") return null;

  const rows = await sql`
    SELECT fa.role_id,
           COALESCE(array_agg(rp.permission_id) FILTER (WHERE rp.permission_id IS NOT NULL), '{}') AS perms
    FROM founder_accounts fa
    LEFT JOIN role_permissions rp ON rp.role_id = fa.role_id
    WHERE fa.id = ${session.accountId} AND fa.is_active
    GROUP BY fa.role_id`;
  if (!rows[0]) return null;
  return {
    accountId: session.accountId,
    roleId: rows[0].role_id,
    permissions: new Set(rows[0].perms as string[]),
  };
}

export async function hasPermission(permission: string): Promise<boolean> {
  const ctx = await getFounderContext();
  return ctx?.permissions.has(permission) ?? false;
}

export class PermissionError extends Error {
  constructor(permission: string) {
    super(`Permission denied: ${permission}`);
    this.name = "PermissionError";
  }
}

/** Throws unless the current founder session holds the permission. */
export async function requirePermission(permission: string): Promise<{
  accountId: string;
  roleId: string;
}> {
  const ctx = await getFounderContext();
  if (!ctx) throw new PermissionError("not authenticated");
  if (!ctx.permissions.has(permission)) throw new PermissionError(permission);
  return { accountId: ctx.accountId, roleId: ctx.roleId };
}

/** Member-side guard: session must be a member. RLS handles row scoping. */
export async function requireMember(): Promise<{ accountId: string }> {
  const session = await getSession();
  if (!session || session.accountType !== "member") {
    throw new PermissionError("member authentication required");
  }
  return { accountId: session.accountId };
}
