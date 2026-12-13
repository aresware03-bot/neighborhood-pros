import { requireMemberPage } from "@/lib/auth/member-guard";
import { sql } from "@/lib/db";
import { StatusBadge } from "@/components/portal/ui";
import ClockPanel from "@/components/portal/clock-panel";
import CorrectionForm from "@/components/portal/correction-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Time" };

export default async function TimePage() {
  const m = await requireMemberPage();
  const [active] = await sql`SELECT id, clock_in FROM time_entries
    WHERE employee_id = ${m.employeeId} AND clock_out IS NULL`;
  const entries = await sql`SELECT id, worked_on, clock_in, clock_out, break_minutes,
    status, correction_note FROM time_entries
    WHERE employee_id = ${m.employeeId}
    ORDER BY worked_on DESC, clock_in DESC LIMIT 30`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Time tracking</h1>
      <ClockPanel active={active ? JSON.parse(JSON.stringify(active)) : null} />
      <h2 className="mt-6 text-lg font-bold text-forest">Your entries</h2>
      {entries.length === 0 ? (
        <p className="mt-2 text-charcoal-light">No time entries yet — clock in to start.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {entries.map((e) => (
            <li key={e.id} className="rounded-xl border border-sage-dark bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-forest">{e.worked_on}</p>
                  <p className="text-sm text-charcoal-light">
                    {new Date(e.clock_in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    {" – "}
                    {e.clock_out ? new Date(e.clock_out).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "…"}
                    {" · break "}{e.break_minutes}m
                  </p>
                  {e.correction_note && (
                    <p className="text-sm text-amber-800">Correction: {e.correction_note}</p>
                  )}
                </div>
                <StatusBadge status={e.status} />
              </div>
              {["submitted", "needs_correction", "rejected"].includes(e.status) && e.clock_out && (
                <CorrectionForm entryId={e.id} />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
