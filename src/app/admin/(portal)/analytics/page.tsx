import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { Card, EmptyState, Section } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  await requirePagePermission("analytics.read");
  const [jobsByStatus, conversion, revenueByService, repeat] = await Promise.all([
    sql`SELECT status, count(*) AS c FROM jobs GROUP BY status ORDER BY c DESC`,
    sql`SELECT
      (SELECT count(*) FROM estimate_requests) AS total,
      (SELECT count(*) FROM estimate_requests WHERE status = 'Converted to Job') AS converted`,
    sql`SELECT s.name, count(j.id) AS jobs, COALESCE(SUM(j.approved_price_cents),0) AS cents
        FROM jobs j JOIN services s ON s.id = j.service_id
        GROUP BY s.name ORDER BY cents DESC`,
    sql`SELECT count(*) AS c FROM (
      SELECT customer_id FROM jobs GROUP BY customer_id HAVING count(*) > 1) r`,
  ]);
  const total = Number(conversion[0].total);
  const converted = Number(conversion[0].converted);

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Analytics</h1>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Card title="Estimate conversion"
          value={total ? `${Math.round((converted / total) * 100)}%` : "—"}
          hint={`${converted} of ${total} requests became jobs`} />
        <Card title="Repeat customers" value={Number(repeat[0].c)} hint="More than one completed booking" />
        <Card title="Jobs by status" value={jobsByStatus.reduce((a, r) => a + Number(r.c), 0)} />
      </div>
      <Section title="Jobs by status">
        {jobsByStatus.length === 0 ? <EmptyState title="No jobs yet" body="—" /> : (
          <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
            {jobsByStatus.map((r) => (
              <li key={r.status} className="flex justify-between p-3 text-sm">
                <span className="font-semibold">{r.status}</span><span>{r.c}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Jobs & approved value by service">
        {revenueByService.length === 0 ? <EmptyState title="No service data" body="—" /> : (
          <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
            {revenueByService.map((r) => (
              <li key={r.name} className="flex justify-between p-3 text-sm">
                <span className="font-semibold">{r.name}</span>
                <span>{r.jobs} jobs · ${(Number(r.cents)/100).toFixed(2)} approved</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-charcoal-light">
          Approved job value only — recorded revenue appears in Finance.
        </p>
      </Section>
    </>
  );
}
