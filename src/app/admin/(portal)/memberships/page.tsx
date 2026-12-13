import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Money, Section } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Memberships" };

export default async function MembershipsPage() {
  await requirePagePermission("memberships.manage");
  const plans = await sql`SELECT id, name, monthly_price_cents, visits_per_month,
    visit_minutes, is_published, description FROM membership_plans ORDER BY monthly_price_cents`;
  const enrollments = await sql`SELECT m.id, m.status, m.billing_status, c.full_name,
    p.name AS plan, m.is_demo_record FROM memberships m
    JOIN customers c ON c.id = m.customer_id JOIN membership_plans p ON p.id = m.plan_id
    ORDER BY m.created_at DESC LIMIT 30`;
  const referrals = await sql`SELECT r.id, r.status, c1.full_name AS referrer,
    c2.full_name AS referred FROM referrals r
    JOIN customers c1 ON c1.id = r.referrer_customer_id
    JOIN customers c2 ON c2.id = r.referred_customer_id
    ORDER BY r.created_at DESC LIMIT 20`;
  const loyalty = await sql`SELECT la.customer_id, la.completed_paid_jobs, la.reward_balance,
    c.full_name FROM loyalty_accounts la JOIN customers c ON c.id = la.customer_id LIMIT 20`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Memberships, loyalty & referrals</h1>
      <p className="mt-1 text-sm text-charcoal-light">
        Plans must be explicitly published to appear publicly. Demo-flagged rows
        are labelled and never mixed with real data.
      </p>

      <Section title="Plans">
        <div className="overflow-x-auto rounded-2xl border border-sage-dark bg-white">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="bg-sage-light text-forest">
              <tr><th className="p-3">Plan</th><th className="p-3">Price/mo</th>
                <th className="p-3">Visits</th><th className="p-3">Published</th><th className="p-3">Demo</th></tr>
            </thead>
            <tbody className="divide-y divide-sage-dark">
              {plans.map((p) => (
                <tr key={p.id}>
                  <td className="p-3 font-bold text-forest">{p.name}
                    <span className="block text-xs text-charcoal-light">{p.description}</span></td>
                  <td className="p-3"><Money cents={p.monthly_price_cents} /></td>
                  <td className="p-3">{p.visits_per_month} × {p.visit_minutes}min</td>
                  <td className="p-3">{p.is_published ? "Yes" : "No"}</td>
                  <td className="p-3">{p.is_published ? "" : p.is_demo_record === true ? "demo" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Enrollments">
        {enrollments.length === 0 ? <EmptyState title="No enrollments" body="Customer memberships appear here." /> : (
          <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
            {enrollments.map((m) => (
              <li key={m.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
                <span className="font-semibold">{m.full_name} — {m.plan}
                  {m.is_demo_record && <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">DEMO</span>}</span>
                <span className="text-charcoal-light">{m.status} · billing: {m.billing_status}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="grid gap-6 sm:grid-cols-2">
        <Section title="Referrals">
          {referrals.length === 0 ? <EmptyState title="No referrals" body="—" /> : (
            <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
              {referrals.map((r) => (
                <li key={r.id} className="flex justify-between p-3 text-sm">
                  <span>{r.referrer} → {r.referred}</span>
                  <span className="font-semibold">{r.status}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Loyalty balances">
          {loyalty.length === 0 ? <EmptyState title="No accounts" body="—" /> : (
            <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
              {loyalty.map((l) => (
                <li key={l.customer_id} className="flex justify-between p-3 text-sm">
                  <span className="font-semibold">{l.full_name}</span>
                  <span>{l.completed_paid_jobs} paid jobs · {l.reward_balance} rewards</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
