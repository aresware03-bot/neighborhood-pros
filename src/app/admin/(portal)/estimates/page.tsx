import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Section, StatusBadge } from "@/components/admin/ui";
import EstimateRequestRow from "@/components/admin/estimate-request-row";

export const dynamic = "force-dynamic";
export const metadata = { title: "Estimates" };

export default async function EstimatesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requirePagePermission("estimates.read");
  const sp = await searchParams;
  const status = sp.status ?? "";

  const rows = await sql`
    SELECT er.id, er.request_name, er.request_contact_method, er.request_contact_detail,
           er.service_address, er.requested_service, er.preferred_window, er.notes,
           er.status, er.created_at, c.id AS customer_id, c.full_name AS customer_name
    FROM estimate_requests er
    LEFT JOIN customers c ON c.id = er.customer_id
    ${status ? sql`WHERE er.status = ${status}` : sql``}
    ORDER BY er.created_at DESC
    LIMIT 50`;

  const services = await sql`SELECT name FROM services WHERE is_active ORDER BY display_order`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Estimate requests</h1>
      <nav aria-label="Filter by status" className="mt-4 flex flex-wrap gap-2">
        {["", "New", "Contacted", "Needs More Information", "Estimate Sent",
          "Approved", "Declined", "Converted to Job", "Closed"].map((s) => (
          <a key={s || "all"} href={`/admin/estimates${s ? `?status=${encodeURIComponent(s)}` : ""}`}
            aria-current={status === s ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-bold ${status === s ? "bg-forest text-white" : "bg-white text-forest border border-sage-dark"}`}>
            {s || "All"}
          </a>
        ))}
      </nav>

      <Section title={`${rows.length} request${rows.length === 1 ? "" : "s"}`}>
        {rows.length === 0 ? (
          <EmptyState title="No requests" body="New estimate requests from the public site will appear here." />
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <EstimateRequestRow key={r.id} request={JSON.parse(JSON.stringify(r))} serviceNames={services.map((s) => s.name)} />
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
