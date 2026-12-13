"use client";

import { useActionState } from "react";
import { approveTimeEntry } from "@/lib/actions/time";

export default function TimeApprovalRow({ entry }: {
  entry: { id: string; worked_on: string; clock_in: string; clock_out: string;
    break_minutes: number; status: string; correction_note: string | null;
    full_name: string; job_title: string | null };
}) {
  const [state, action, pending] = useActionState(approveTimeEntry, {});
  const hours = entry.clock_out
    ? ((new Date(entry.clock_out).getTime() - new Date(entry.clock_in).getTime()) / 3600000
       - entry.break_minutes / 60).toFixed(2)
    : "running…";

  return (
    <li className="rounded-2xl border border-sage-dark bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold text-forest">{entry.full_name} — {entry.worked_on}</p>
          <p className="text-sm text-charcoal-light">
            {new Date(entry.clock_in).toLocaleTimeString()} –{" "}
            {entry.clock_out ? new Date(entry.clock_out).toLocaleTimeString() : "—"}
            {" · break "} {entry.break_minutes}m {" · "} {hours}h
            {entry.job_title ? ` · ${entry.job_title}` : ""}
          </p>
          {entry.correction_note && (
            <p className="mt-1 text-sm text-amber-800">Correction note: {entry.correction_note}</p>
          )}
        </div>
        <form action={action} className="flex gap-2">
          <input type="hidden" name="entryId" value={entry.id} />
          <button name="decision" value="approve" disabled={pending}
            className="rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
            Approve
          </button>
          <button name="decision" value="reject" disabled={pending}
            className="rounded-lg border-2 border-red-600 px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-60">
            Reject
          </button>
        </form>
      </div>
      {state.error && <p className="mt-2 text-sm font-semibold text-red-700">{state.error}</p>}
      {state.ok && <p className="mt-2 text-sm font-semibold text-emerald-700">Recorded.</p>}
    </li>
  );
}
