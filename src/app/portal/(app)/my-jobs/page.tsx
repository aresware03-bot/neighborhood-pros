import { requireMemberPage } from "@/lib/auth/member-guard";
import { sql } from "@/lib/db";
import { StatusBadge } from "@/components/portal/ui";
import Link from "next/link";
import { JobActions } from "@/components/portal/job-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Jobs" };

export default async function MyJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; filter?: string }>;
}) {
  const m = await requireMemberPage();
  const sp = await searchParams;

  // detail view
  if (sp.id) {
    // RLS: only assigned jobs are visible
    const [job] = await sql`
      SELECT j.id, j.title, j.scope, j.status, j.scheduled_date, j.start_window,
             j.service_address, j.approved_price_cents, j.customer_instructions,
             j.completion_notes
      FROM jobs j
      JOIN job_assignments ja ON ja.job_id = j.id AND ja.employee_id = ${m.employeeId}
      WHERE j.id = ${sp.id}`;
    if (!job) {
      return <p className="rounded-xl bg-red-50 p-4 font-semibold text-red-800">Job not found among your assignments.</p>;
    }
    const teammates = await sql`
      SELECT e.full_name FROM job_assignments ja
      JOIN employees e ON e.id = ja.employee_id
      WHERE ja.job_id = ${sp.id} AND e.id <> ${m.employeeId}`;
    const notes = await sql`
      SELECT n.note, n.created_at, e.full_name
      FROM job_notes n LEFT JOIN employees e ON e.id = n.author_employee
      WHERE n.job_id = ${sp.id} AND n.visibility = 'assigned_team'
      ORDER BY n.created_at DESC`;
    return <JobDetail job={JSON.parse(JSON.stringify(job))} teammates={teammates.map((t) => t.full_name)} notes={JSON.parse(JSON.stringify(notes))} />;
  }

  // list view
  const filter = sp.filter ?? "upcoming";
  const where = {
    upcoming: sql`j.status IN ('Scheduled','Assigned','Accepted','On the Way','Arrived','In Progress')`,
    completed: sql`j.status = 'Completed'`,
    cancelled: sql`j.status IN ('Cancelled','Unable to Complete')`,
    all: sql`true`,
  }[filter] ?? sql`j.status IN ('Scheduled','Assigned','Accepted','On the Way','Arrived','In Progress')`;

  const jobs = await sql`
    SELECT j.id, j.title, j.status, j.scheduled_date, j.start_window, j.service_address
    FROM jobs j
    JOIN job_assignments ja ON ja.job_id = j.id AND ja.employee_id = ${m.employeeId}
    WHERE ${where}
    ORDER BY j.scheduled_date NULLS LAST, j.created_at DESC
    LIMIT 50`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">My Jobs</h1>
      <nav aria-label="Filter jobs" className="mt-3 flex flex-wrap gap-2">
        {["upcoming", "completed", "cancelled", "all"].map((f) => (
          <a key={f} href={`/portal/my-jobs?filter=${f}`}
            aria-current={filter === f ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-bold capitalize ${filter === f ? "bg-forest text-white" : "bg-white text-forest border border-sage-dark"}`}>
            {f}
          </a>
        ))}
      </nav>
      {jobs.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-sage-dark bg-white p-8 text-center text-charcoal-light">
          No {filter === "all" ? "" : filter + " "}jobs right now.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {jobs.map((j) => (
            <li key={j.id}>
              <Link href={`/portal/my-jobs?id=${j.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-dark bg-white p-4">
                <div>
                  <p className="font-bold text-forest">{j.title}</p>
                  <p className="text-sm text-charcoal-light">
                    {j.scheduled_date ?? "unscheduled"} {j.start_window ?? ""} · {j.service_address}
                  </p>
                </div>
                <StatusBadge status={j.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function JobDetail({ job, teammates, notes }: {
  job: { id: string; title: string; scope: string; status: string;
    scheduled_date: string | null; start_window: string | null;
    service_address: string; approved_price_cents: number | null;
    customer_instructions: string; completion_notes: string | null };
  teammates: string[];
  notes: Array<{ note: string; created_at: string; full_name: string | null }>;
}) {
  return (
    <>
      <Link href="/portal/my-jobs" className="text-sm font-bold text-forest underline">← All jobs</Link>
      <div className="mt-3 rounded-2xl border border-sage-dark bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-black text-forest">{job.title}</h1>
          <StatusBadge status={job.status} />
        </div>
        <dl className="mt-3 grid gap-2 text-sm">
          <div><dt className="font-bold inline">When: </dt>
            <dd className="inline">{job.scheduled_date ?? "unscheduled"} {job.start_window ?? ""}</dd></div>
          <div><dt className="font-bold inline">Where: </dt>
            <dd className="inline">{job.service_address}</dd></div>
          <div><dt className="font-bold inline">Agreed price: </dt>
            <dd className="inline">{job.approved_price_cents !== null ? `$${(job.approved_price_cents / 100).toFixed(2)}` : "—"}</dd></div>
          {teammates.length > 0 && (
            <div><dt className="font-bold inline">Teammates: </dt><dd className="inline">{teammates.join(", ")}</dd></div>
          )}
          {job.scope && <div><dt className="font-bold">Scope:</dt><dd>{job.scope}</dd></div>}
          {job.customer_instructions && (
            <div><dt className="font-bold">Instructions:</dt><dd>{job.customer_instructions}</dd></div>
          )}
        </dl>
        <JobActions job={{ id: job.id, status: job.status }} />
      </div>
      {notes.length > 0 && (
        <div className="mt-4">
          <h2 className="font-bold text-forest">Notes</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {notes.map((n, i) => (
              <li key={i} className="rounded-lg bg-white border border-sage-dark p-2">
                {n.note} <span className="text-charcoal-light">— {n.full_name ?? "team"}, {new Date(n.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
