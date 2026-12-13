import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Money, Section } from "@/components/admin/ui";
import TimeApprovalRow from "@/components/admin/time-approval-row";

export const dynamic = "force-dynamic";
export const metadata = { title: "Time records" };

export default async function TimeRecordsPage() {
  await requirePagePermission("timerecords.approve");

  const pending = await sql`
    SELECT te.id, te.worked_on, te.clock_in, te.clock_out, te.break_minutes,
           te.status, te.correction_note, e.full_name, j.title AS job_title
    FROM time_entries te
    JOIN employees e ON e.id = te.employee_id
    LEFT JOIN jobs j ON j.id = te.job_id
    WHERE te.status IN ('submitted','needs_correction')
    ORDER BY te.worked_on DESC LIMIT 50`;
  const recent = await sql`
    SELECT te.id, te.worked_on, te.status, e.full_name
    FROM time_entries te JOIN employees e ON e.id = te.employee_id
    ORDER BY te.updated_at DESC LIMIT 20`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Time records</h1>
      <p className="mt-1 text-sm text-charcoal-light">
        Record review and approvals. This is not a payroll system; payroll is
        handled externally.
      </p>

      <Section title="Awaiting review">
        {pending.length === 0 ? (
          <EmptyState title="Nothing to review" body="Submitted hours appear here." />
        ) : (
          <ul className="space-y-3">
            {pending.map((t) => (
              <TimeApprovalRow key={t.id} entry={JSON.parse(JSON.stringify(t))} />
            ))}
          </ul>
        )}
      </Section>

      <Section title="Recently updated">
        {recent.length === 0 ? <EmptyState title="No entries" body="—" /> : (
          <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
            {recent.map((r) => (
              <li key={r.id} className="flex justify-between p-3 text-sm">
                <span className="font-semibold">{r.full_name}</span>
                <span>{r.worked_on} · {r.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
