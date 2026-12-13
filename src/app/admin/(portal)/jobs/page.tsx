import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Section, StatusBadge, Money } from "@/components/admin/ui";
import JobRow from "@/components/admin/job-row";
import { JobCreateFormClient } from "@/components/admin/job-create-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jobs" };

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  await requirePagePermission("jobs.read");
  const sp = await searchParams;
  const status = sp.status ?? "";
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const perPage = 20;

  const rows = await sql`
    SELECT j.id, j.job_number, j.title, j.status, j.scheduled_date, j.start_window,
           j.approved_price_cents, j.service_address, c.full_name AS customer_name,
           (SELECT json_agg(e.full_name) FROM job_assignments ja
             JOIN employees e ON e.id = ja.employee_id WHERE ja.job_id = j.id) AS assignees
    FROM jobs j JOIN customers c ON c.id = j.customer_id
    ${status ? sql`WHERE j.status = ${status}` : sql``}
    ORDER BY j.job_number DESC
    LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`;
  const total = Number((await sql`
    SELECT count(*) AS c FROM jobs ${status ? sql`WHERE status = ${status}` : sql``}`)[0].c);
  const pages = Math.max(1, Math.ceil(total / perPage));

  const employees = await sql`
    SELECT id, full_name FROM employees WHERE status = 'active' ORDER BY full_name`;
  const customers = await sql`
    SELECT id, full_name, service_address FROM customers
    WHERE deactivated_at IS NULL ORDER BY full_name LIMIT 200`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Jobs</h1>

      <nav aria-label="Filter by status" className="mt-4 flex flex-wrap gap-2">
        {["", "Draft", "Scheduled", "Assigned", "Accepted", "On the Way", "Arrived",
          "In Progress", "Completed", "Needs Assistance", "Unable to Complete", "Cancelled"].map((s) => (
          <a key={s || "all"} href={`/admin/jobs${s ? `?status=${encodeURIComponent(s)}` : ""}`}
            aria-current={status === s ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${status === s ? "bg-forest text-white" : "bg-white text-forest border border-sage-dark"}`}>
            {s || "All"}
          </a>
        ))}
      </nav>

      <Section title={`New job`}>
        <JobCreateFormClient customers={JSON.parse(JSON.stringify(customers))} />
      </Section>

      <Section title={`${total} job${total === 1 ? "" : "s"}`}>
        {rows.length === 0 ? (
          <EmptyState title="No jobs" body="Create a job above or convert an approved estimate." />
        ) : (
          <ul className="space-y-3">
            {rows.map((j) => (
              <JobRow key={j.id} job={JSON.parse(JSON.stringify(j))}
                employees={JSON.parse(JSON.stringify(employees))} />
            ))}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="mt-3 flex gap-2">
            {Array.from({ length: Math.min(pages, 10) }, (_, i) => i + 1).map((p) => (
              <a key={p} href={`/admin/jobs?status=${encodeURIComponent(status)}&page=${p}`}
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
