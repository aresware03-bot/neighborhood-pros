import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getFounderContext } from "@/lib/auth/rbac";
import AdminSidebar, { type NavItem } from "@/components/admin/sidebar";

export const dynamic = "force-dynamic";

const NAV: NavItem[] = [
  { href: "/admin/dashboard", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/admin/customers", label: "Customers", icon: "Users" },
  { href: "/admin/estimates", label: "Estimates", icon: "FileText" },
  { href: "/admin/jobs", label: "Jobs", icon: "Briefcase" },
  { href: "/admin/team", label: "Team", icon: "HardHat" },
  { href: "/admin/time-records", label: "Time records", icon: "Clock" },
  { href: "/admin/finance", label: "Finance", icon: "DollarSign" },
  { href: "/admin/inventory", label: "Inventory", icon: "Package" },
  { href: "/admin/memberships", label: "Memberships", icon: "IdCard" },
  { href: "/admin/feedback", label: "Feedback", icon: "MessageSquare" },
  { href: "/admin/announcements", label: "Announcements", icon: "Megaphone" },
  { href: "/admin/analytics", label: "Analytics", icon: "BarChart3" },
  { href: "/admin/settings", label: "Settings", icon: "Settings" },
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // Pages under /admin/login are NOT under this layout (separate route file);
  // this layout is only for authenticated areas. Guard:
  const ctx = await getFounderContext();
  if (!ctx) redirect("/admin/login");

  // Note: role-based menu filtering is presentation only; every page/action
  // re-verifies permissions server-side via requirePagePermission().
  return (
    <div className="min-h-screen bg-sage-light lg:pl-60">
      <AdminSidebar items={NAV} userName={await founderName(ctx.accountId)} roleName={ctx.roleId} />
      <div className="mx-auto max-w-6xl px-4 py-6">{children}</div>
    </div>
  );
}

async function founderName(accountId: string): Promise<string> {
  const { sql } = await import("@/lib/db");
  const rows = await sql`SELECT full_name FROM founder_accounts WHERE id = ${accountId}`;
  return rows[0]?.full_name ?? "Founder";
}


