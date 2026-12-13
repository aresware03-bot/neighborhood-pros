import { requireMemberPage } from "@/lib/auth/member-guard";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Earnings" };

export default async function EarningsPage() {
  const m = await requireMemberPage();
  const summary = await sql`
    SELECT period_month, approved_hours, submitted_hours FROM earnings_summary
    WHERE employee_id = ${m.employeeId} ORDER BY period_month DESC LIMIT 6`;
  const rates = await sql`SELECT rate_cents_per_hour, effective_from FROM pay_rate_history
    WHERE employee_id = ${m.employeeId} AND effective_from <= CURRENT_DATE
    ORDER BY effective_from DESC LIMIT 1`;
  const payments = await sql`SELECT pr.amount_cents, pr.received_at FROM payment_records pr
    JOIN jobs j ON j.id = pr.job_id
    JOIN job_assignments ja ON ja.job_id = j.id AND ja.employee_id = ${m.employeeId}
    ORDER BY pr.received_at DESC LIMIT 5`;
  const rate = rates[0]?.rate_cents_per_hour;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">My earnings</h1>
      <p className="mt-1 text-sm text-charcoal-light">
        Figures below are <strong>estimates based on approved hours</strong> — they
        are not a promise of pay and not a payroll record. Actual pay is
        processed by the business outside this app.
      </p>

      {rate !== undefined && (
        <p className="mt-3 rounded-xl border border-sage-dark bg-white p-4 text-sm">
          Your approved rate: <strong>${(Number(rate) / 100).toFixed(2)}/hour</strong>
        </p>
      )}

      <h2 className="mt-6 text-lg font-bold text-forest">Hours by month</h2>
      {summary.length === 0 ? (
        <p className="mt-2 text-charcoal-light">No hours recorded yet.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {summary.map((s) => {
            const est = rate !== undefined
              ? (Number(s.approved_hours) * (Number(rate) / 100)).toFixed(2)
              : null;
            return (
              <li key={s.period_month} className="rounded-xl border border-sage-dark bg-white p-4 text-sm">
                <p className="font-bold text-forest">{s.period_month}</p>
                <p>Approved: <strong>{Number(s.approved_hours).toFixed(1)}h</strong> ·
                   Awaiting approval: {Number(s.submitted_hours).toFixed(1)}h</p>
                {est !== null && (
                  <p className="mt-1 text-charcoal-light">
                    Estimated gross (approved × rate): <strong>${est}</strong> — estimate only, not paid wages.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-6 text-lg font-bold text-forest">Job payments (informational)</h2>
      <p className="mt-1 text-sm text-charcoal-light">
        Payments your team&apos;s jobs received — shown for transparency, not your wages.
      </p>
      {payments.length === 0 ? (
        <p className="mt-2 text-charcoal-light">None recorded.</p>
      ) : (
        <ul className="mt-2 space-y-1 text-sm">
          {payments.map((p, i) => (
            <li key={i} className="rounded-lg border border-sage-dark bg-white p-3">
              ${(Number(p.amount_cents) / 100).toFixed(2)} · {new Date(p.received_at).toLocaleDateString()}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
