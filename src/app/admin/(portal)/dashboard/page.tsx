import { requireAdminPage } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { Card, Section, EmptyState, StatusBadge } from "@/components/admin/ui";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function AdminDashboard() {
  await requireAdminPage();

  const [
    customersQ, activeEmployeesQ, upcomingJobsQ, awaitingAssignmentQ,
    pendingEstimatesQ, revenueQ, recentQ, alertsQ,
  ] = await Promise.all([
    sql`SELECT count(*) AS c FROM customers WHERE deactivated_at IS NULL`,
    sql`SELECT count(*) AS c FROM employees WHERE status = 'active'`,
    sql`SELECT count(*) AS c FROM jobs WHERE status IN ('Scheduled','Assigned','Accepted')
        AND scheduled_date >= CURRENT_DATE`,
    sql`SELECT count(*) AS c FROM jobs WHERE status = 'Scheduled'
        AND NOT EXISTS (SELECT 1 FROM job_assignments ja WHERE ja.job_id = jobs.id)`,
    sql`SELECT count(*) AS c FROM estimate_requests WHERE status = 'New'`,
    sql`SELECT COALESCE(SUM(amount_cents),0) AS s FROM payment_records`,
    sql`SELECT a.action, a.entity_type, a.created_at, f.full_name
        FROM audit_logs a LEFT JOIN founder_accounts f ON f.id = a.actor_id
        ORDER BY a.created_at DESC LIMIT 8`,
    sql`SELECT id, title, scope, service_address, status FROM jobs
        WHERE status = 'Needs Assistance' OR status = 'Unable to Complete'
        ORDER BY updated_at DESC LIMIT 5`,
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- postgres.js Row type is structural; count queries return { c } here
const num = (r: any) => Number(r[0].c);

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Dashboard</h1>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card title="Customers" value={num(customersQ)} />
        <Card title="Active employees" value={num(activeEmployeesQ)} />
        <Card title="Pending estimates" value={num(pendingEstimatesQ)}
          tone={num(pendingEstimatesQ) > 0 ? "warning" : "default"}
          hint={num(pendingEstimatesQ) > 0 ? "Needs follow-up" : "All caught up"} />
        <Card title="Upcoming jobs" value={num(upcomingJobsQ)} tone="good" />
        <Card title="Jobs awaiting assignment" value={num(awaitingAssignmentQ)}
          tone={num(awaitingAssignmentQ) > 0 ? "warning" : "default"} />
        <Card title="Recorded revenue"
          value={"$" + (Number(revenueQ[0].s) / 100).toFixed(2)}
          hint="Actual recorded payments only" />
      </div>

      <Section title="Alerts & outstanding tasks">
        {alertsQ.length > 0 ? (
          <ul className="space-y-2">
            {alertsQ.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-dark bg-white p-4">
                <div>
                  <p className="font-bold text-forest">{j.title}</p>
                  <p className="text-sm text-charcoal-light">{j.service_address}</p>
                </div>
                <StatusBadge status={j.status} />
                <Link href={`/admin/jobs?id=${j.id}`} className="font-bold text-forest underline">
                  Open job
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No alerts" body="Nothing needs attention right now." />
        )}
      </Section>

      <Section title="Recent activity">
        {recentQ.length > 0 ? (
          <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
            {recentQ.map((r, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
                <span className="font-semibold text-charcoal">{r.action}</span>
                <span className="text-charcoal-light">
                  {r.full_name ?? "system"} · {new Date(r.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No activity yet" body="Actions taken in the portal will appear here." />
        )}
      </Section>
    </>
  );
}
