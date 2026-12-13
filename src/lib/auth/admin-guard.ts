import { redirect } from "next/navigation";
import { getFounderContext, hasPermission, PermissionError } from "./rbac";
import { auditLog } from "./audit";

/** Guard for admin pages: redirects to login when no founder session. */
export async function requireAdminPage() {
  const ctx = await getFounderContext();
  if (!ctx) redirect("/admin/login");
  return ctx;
}

/** Same, but tells the login page the session expired (vs. plain visit). */
export async function requireAdminPageWithExpiry() {
  const ctx = await getFounderContext();
  if (!ctx) redirect("/admin/login?expired=1");
  return ctx;
}

/** Guard for admin pages that need a specific permission. */
export async function requirePagePermission(permission: string) {
  const ctx = await requireAdminPage();
  if (!(await hasPermission(permission))) {
    await auditLog({ actorType: "founder", actorId: ctx.accountId,
      action: "admin.page_denied", entityType: "permission",
      details: { permission, role: ctx.roleId } });
    // render an access-denied page rather than error
    redirect("/admin/denied?perm=" + encodeURIComponent(permission));
  }
  return ctx;
}

export { PermissionError };
