import { requireMemberPage } from "@/lib/auth/member-guard";
import { sql } from "@/lib/db";
import { StatusBadge } from "@/components/portal/ui";
import { AvailabilityForm, TimeOffForm } from "@/components/portal/schedule-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Schedule" };

const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

export default async function SchedulePage() {
  const m = await requireMemberPage();
  const upcoming = await sql`
    SELECT j.id, j.title, j.scheduled_date, j.start_window, j.status, j.service_address
    FROM jobs j JOIN job_assignments ja ON ja.job_id = j.id AND ja.employee_id = ${m.employeeId}
    WHERE j.status NOT IN ('Completed','Cancelled') AND j.scheduled_date IS NOT NULL
    ORDER BY j.scheduled_date LIMIT 20`;
  const availability = await sql`SELECT weekday, available_from, available_to
    FROM availability WHERE employee_id = ${m.employeeId} ORDER BY weekday`;
  const timeOff = await sql`SELECT id, start_date, end_date, reason, status
    FROM time_off_requests WHERE employee_id = ${m.employeeId}
    ORDER BY start_date DESC LIMIT 10`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">My schedule</h1>

      <h2 className="mt-4 text-lg font-bold text-forest">Upcoming assignments</h2>
      {upcoming.length === 0 ? <p className="mt-1 text-charcoal-light">Nothing scheduled.</p> : (
        <ul className="mt-2 space-y-2">
          {upcoming.map((j) => (
            <li key={j.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-sage-dark bg-white p-3 text-sm">
              <span><strong>{j.scheduled_date}</strong> {j.start_window ?? ""} — {j.title}</span>
              <StatusBadge status={j.status} />
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-6 text-lg font-bold text-forest">My weekly availability</h2>
      {availability.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {availability.map((a) => (
            <li key={`${a.weekday}-${a.available_from}`} className="rounded-lg border border-sage-dark bg-white p-2">
              {DAYS[a.weekday]}: {String(a.available_from).slice(0,5)}–{String(a.available_to).slice(0,5)}
            </li>
          ))}
        </ul>
      )}
      <AvailabilityForm />

      <h2 className="mt-6 text-lg font-bold text-forest">Time-off requests</h2>
      {timeOff.length === 0 ? <p className="mt-1 text-charcoal-light">None requested.</p> : (
        <ul className="mt-2 space-y-1 text-sm">
          {timeOff.map((t) => (
            <li key={t.id} className="flex justify-between rounded-lg border border-sage-dark bg-white p-2">
              <span>{t.start_date} → {t.end_date}: {t.reason}</span>
              <StatusBadge status={t.status} />
            </li>
          ))}
        </ul>
      )}
      <TimeOffForm />
    </>
  );
}
