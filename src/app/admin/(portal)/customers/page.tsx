import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Section, Money } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  await requirePagePermission("crm.read");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const perPage = 20;

  const where = q
    ? sql`(c.full_name ILIKE ${"%" + q + "%"} OR c.email ILIKE ${"%" + q + "%"} OR c.service_address ILIKE ${"%" + q + "%"})`
    : sql`true`;

  const rows = await sql`
    SELECT c.id, c.full_name, c.email, c.phone, c.service_address,
           c.preferred_contact_method,
           (SELECT count(*) FROM jobs j WHERE j.customer_id = c.id) AS job_count,
           (SELECT COALESCE(SUM(pr.amount_cents),0) FROM payment_records pr
             WHERE pr.customer_id = c.id) AS paid_cents
    FROM customers c
    WHERE ${where} AND c.deactivated_at IS NULL
    ORDER BY c.full_name
    LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`;
  const total = Number((await sql`
    SELECT count(*) AS c FROM customers c WHERE ${where} AND c.deactivated_at IS NULL`)[0].c);
  const pages = Math.max(1, Math.ceil(total / perPage));

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Customers</h1>
      <form className="mt-4 flex gap-2" action="/admin/customers">
        <input name="q" defaultValue={q} placeholder="Search name, email, address"
          className="w-full max-w-md rounded-lg border border-sage-dark px-4 py-2.5"
          aria-label="Search customers" />
        <button className="rounded-lg bg-forest px-5 py-2.5 font-bold text-white">Search</button>
      </form>

      <Section title={`${total} customer${total === 1 ? "" : "s"}`}>
        {rows.length === 0 ? (
          <EmptyState title="No customers found"
            body={q ? "Try a different search." : "Customers appear here after estimate requests are reviewed."} />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-sage-dark bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-sage-light text-forest">
                <tr>
                  <th className="p-3">Name</th>
                  <th className="p-3">Contact</th>
                  <th className="p-3">Address</th>
                  <th className="p-3">Jobs</th>
                  <th className="p-3">Recorded payments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sage-dark">
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3 font-bold text-forest">{c.full_name}</td>
                    <td className="p-3">
                      {c.email ?? "—"}{c.phone ? ` · ${c.phone}` : ""}
                      <span className="block text-xs text-charcoal-light">
                        prefers {c.preferred_contact_method}
                      </span>
                    </td>
                    <td className="p-3">{c.service_address}</td>
                    <td className="p-3">{c.job_count}</td>
                    <td className="p-3"><Money cents={Number(c.paid_cents)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="mt-3 flex gap-2">
            {Array.from({ length: Math.min(pages, 10) }, (_, i) => i + 1).map((p) => (
              <a key={p} href={`/admin/customers?q=${encodeURIComponent(q)}&page=${p}`}
                aria-current={p === page ? "page" : undefined}
                className={`rounded px-3 py-1.5 text-sm font-bold ${p === page ? "bg-forest text-white" : "bg-white text-forest border border-sage-dark"}`}>
                {p}
              </a>
            ))}
          </nav>
        )}
      </Section>
    </>
  );
}
