import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Money, Section, Card } from "@/components/admin/ui";
import PaymentRecordForm from "@/components/admin/payment-record-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Finance" };

export default async function FinancePage() {
  await requirePagePermission("finance.read");

  const [revenue, expenses, refunds, payments, expenseRows] = await Promise.all([
    sql`SELECT COALESCE(SUM(amount_cents),0) AS s FROM payment_records`,
    sql`SELECT COALESCE(SUM(amount_cents),0) AS s FROM expenses`,
    sql`SELECT COALESCE(SUM(amount_cents),0) AS s FROM refunds`,
    sql`SELECT pr.id, pr.amount_cents, pr.method, pr.received_at, c.full_name,
               f.full_name AS recorded_by_name
        FROM payment_records pr
        JOIN customers c ON c.id = pr.customer_id
        JOIN founder_accounts f ON f.id = pr.recorded_by
        ORDER BY pr.received_at DESC LIMIT 20`,
    sql`SELECT e.id, e.description, e.amount_cents, e.spent_on, fc.name AS category
        FROM expenses e JOIN financial_categories fc ON fc.id = e.category_id
        ORDER BY e.spent_on DESC LIMIT 20`,
  ]);

  const customerRows = await sql`SELECT id, full_name FROM customers
    WHERE deactivated_at IS NULL ORDER BY full_name LIMIT 200`;
  const customerList = customerRows;
  const rev = Number(revenue[0].s);
  const exp = Number(expenses[0].s);
  const ref = Number(refunds[0].s);

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Finance</h1>
      <p className="mt-1 text-sm text-charcoal-light">
        Revenue shown is <strong>recorded payments only</strong> — estimates and
        booked-but-unpaid jobs are never counted as revenue. No card data is
        stored; payments are recorded manually until a provider is configured.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Card title="Recorded revenue" value={"$" + (rev / 100).toFixed(2)} tone="good" />
        <Card title="Expenses" value={"$" + (exp / 100).toFixed(2)} />
        <Card title="Refunds" value={"$" + (ref / 100).toFixed(2)}
          tone={ref > 0 ? "warning" : "default"} />
      </div>
      <p className="mt-2 text-sm font-semibold text-charcoal">
        Net (revenue − expenses − refunds): {"$" + ((rev - exp - ref) / 100).toFixed(2)}
      </p>

      <Section title="Record a payment">
        <PaymentRecordForm customers={JSON.parse(JSON.stringify(customerList))} />
      </Section>

      <Section title="Recent payments">
        {payments.length === 0 ? (
          <EmptyState title="No payments recorded" body="Recorded customer payments appear here with who recorded them." />
        ) : (
          <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
                <span className="font-bold text-forest">{c(p.full_name)} — <Money cents={p.amount_cents} /></span>
                <span className="text-charcoal-light">
                  {p.method} · by {p.recorded_by_name} · {new Date(p.received_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Recent expenses">
        {expenseRows.length === 0 ? <EmptyState title="No expenses" body="—" /> : (
          <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
            {expenseRows.map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
                <span className="font-semibold">{e.description}</span>
                <span className="text-charcoal-light">{e.category} · <Money cents={e.amount_cents} /> · {e.spent_on}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

// small helper to keep template tidy
function c(s: string) { return s; }
