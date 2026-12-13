import { requireMemberPage } from "@/lib/auth/member-guard";
import { sql } from "@/lib/db";
import { StatusBadge } from "@/components/portal/ui";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team Portal" };

export default async function PortalDashboard() {
  const m = await requireMemberPage();

  const [upcoming, today, recentCompleted, hours, pending, announcements, notifs] =
    await Promise.all([
      sql`SELECT j.id, j.title, j.status, j.scheduled_date, j.start_window, j.service_address
          FROM jobs j
          JOIN job_assignments ja ON ja.job_id = j.id AND ja.employee_id = ${m.employeeId}
          WHERE j.status IN ('Scheduled','Assigned','Accepted','On the Way','Arrived','In Progress')
            AND (j.scheduled_date IS NULL OR j.scheduled_date >= CURRENT_DATE)
          ORDER BY j.scheduled_date NULLS LAST LIMIT 5`,
      sql`SELECT j.id, j.title, j.status, j.start_window, j.service_address
          FROM jobs j
          JOIN job_assignments ja ON ja.job_id = j.id AND ja.employee_id = ${m.employeeId}
          WHERE j.scheduled_date = CURRENT_DATE
            AND j.status NOT IN ('Completed','Cancelled')`,
      sql`SELECT j.id, j.title, j.status, j.scheduled_date
          FROM jobs j
          JOIN job_assignments ja ON ja.job_id = j.id AND ja.employee_id = ${m.employeeId}
          WHERE j.status IN ('Completed','Unable to Complete')
          ORDER BY j.updated_at DESC LIMIT 3`,
      sql`SELECT
            COALESCE(SUM(EXTRACT(EPOCH FROM (clock_out - clock_in))/3600 - break_minutes/60.0)
              FILTER (WHERE status = 'approved'), 0) AS approved,
            COALESCE(SUM(EXTRACT(EPOCH FROM (clock_out - clock_in))/3600 - break_minutes/60.0)
              FILTER (WHERE status = 'submitted'), 0) AS submitted
          FROM time_entries
          WHERE employee_id = ${m.employeeId} AND clock_out IS NOT NULL`,
      sql`SELECT count(*) AS c FROM time_entries
          WHERE employee_id = ${m.employeeId} AND status IN ('submitted','needs_correction')`,
      sql`SELECT a.id, a.title, a.body, a.requires_acknowledgement,
            (SELECT 1 FROM announcement_acknowledgements aa
              WHERE aa.announcement_id = a.id AND aa.employee_id = ${m.employeeId}) AS acked
          FROM announcements a
          WHERE a.audience = 'all_members'
             OR (a.audience = 'team' AND EXISTS (
               SELECT 1 FROM team_members tm
               JOIN announcements a2 ON a2.team_id = tm.team_id
               WHERE a2.id = a.id AND tm.employee_id = ${m.employeeId}))
          ORDER BY a.published_at DESC LIMIT 3`,
      sql`SELECT title, body, created_at FROM notifications
          WHERE recipient_type = 'member' AND recipient_id = ${m.accountId}
            AND read_at IS NULL ORDER BY created_at DESC LIMIT 5`,
    ]);

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Your day</h1>

      {notifs.length > 0 && (
        <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <p className="text-sm font-bold uppercase tracking-wide text-amber-800">Notifications</p>
          <ul className="mt-2 space-y-1 text-sm">
            {notifs.map((n, i) => (
              <li key={i}><strong>{n.title}</strong> — {n.body}</li>
            ))}
          </ul>
        </div>
      )}

      <section className="mt-5" aria-labelledby="today-h">
        <h2 id="today-h" className="text-lg font-bold text-forest">Today</h2>
        {today.length === 0 ? (
          <p className="mt-2 text-charcoal-light">No jobs scheduled for today.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {today.map((j) => (
              <li key={j.id}>
                <Link href={`/portal/my-jobs?id=${j.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-dark bg-white p-4">
                  <div>
                    <p className="font-bold text-forest">{j.title}</p>
                    <p className="text-sm text-charcoal-light">{j.start_window ?? ""} · {j.service_address}</p>
                  </div>
                  <StatusBadge status={j.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6" aria-labelledby="upcoming-h">
        <h2 id="upcoming-h" className="text-lg font-bold text-forest">Upcoming jobs</h2>
        {upcoming.length === 0 ? (
          <p className="mt-2 text-charcoal-light">Nothing assigned yet — check back soon.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {upcoming.map((j) => (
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
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-2" aria-labelledby="hours-h">
        <h2 id="hours-h" className="sr-only">Hours</h2>
        <div className="rounded-xl border border-sage-dark bg-white p-4">
          <p className="text-sm font-semibold uppercase text-charcoal-light">Approved hours</p>
          <p className="text-2xl font-black text-forest">{Number(hours[0]?.approved ?? 0).toFixed(1)}h</p>
        </div>
        <div className="rounded-xl border border-sage-dark bg-white p-4">
          <p className="text-sm font-semibold uppercase text-charcoal-light">Pending review</p>
          <p className="text-2xl font-black text-forest">
            {Number(hours[0]?.submitted ?? 0).toFixed(1)}h
            {Number(pending[0].c) > 0 && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                {pending[0].c} entries
              </span>
            )}
          </p>
        </div>
      </section>

      <section className="mt-6" aria-labelledby="ann-h">
        <h2 id="ann-h" className="text-lg font-bold text-forest">Announcements</h2>
        {announcements.length === 0 ? (
          <p className="mt-2 text-charcoal-light">No announcements right now.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {announcements.map((a) => (
              <li key={a.id} className="rounded-xl border border-sage-dark bg-white p-4">
                <p className="font-bold text-forest">
                  {a.title}
                  {a.requires_acknowledgement && !a.acked && (
                    <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                      Please acknowledge
                    </span>
                  )}
                </p>
                <p className="mt-1 text-sm">{a.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {recentCompleted.length > 0 && (
        <section className="mt-6" aria-labelledby="recent-h">
          <h2 id="recent-h" className="text-lg font-bold text-forest">Recently finished</h2>
          <ul className="mt-2 space-y-2">
            {recentCompleted.map((j) => (
              <li key={j.id} className="flex justify-between rounded-xl border border-sage-dark bg-white p-3 text-sm">
                <span className="font-semibold">{j.title}</span>
                <StatusBadge status={j.status} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <form action="/portal/logout" className="mt-8">
        <button className="rounded-lg border border-sage-dark bg-white px-5 py-2.5 font-bold text-forest">
          Sign out
        </button>
      </form>
    </>
  );
}
