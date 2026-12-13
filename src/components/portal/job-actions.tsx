"use client";

import { useActionState } from "react";
import { updateJobStatus, addJobNote } from "@/lib/actions/member";

const FLOW: Record<string, Array<{ to: string; label: string }>> = {
  Assigned: [{ to: "Accepted", label: "Accept job" }],
  Accepted: [
    { to: "On the Way", label: "On the way" },
    { to: "Needs Assistance", label: "Need help" },
  ],
  "On the Way": [
    { to: "Arrived", label: "I've arrived" },
    { to: "Unable to Complete", label: "Can't complete" },
  ],
  Arrived: [
    { to: "In Progress", label: "Start work" },
    { to: "Unable to Complete", label: "Can't complete" },
  ],
  "In Progress": [
    { to: "Completed", label: "Mark completed" },
    { to: "Needs Assistance", label: "Need help" },
    { to: "Unable to Complete", label: "Can't complete" },
  ],
};

export function JobActions({ job }: { job: { id: string; status: string } }) {
  const [statusState, statusAction, statusPending] = useActionState(updateJobStatus, {});
  const [noteState, noteAction, notePending] = useActionState(addJobNote, {});
  const next = FLOW[job.status] ?? [];
  const needsNoteFor = (to: string) => to === "Completed" || to === "Unable to Complete" || to === "Needs Assistance";

  return (
    <div className="mt-4 grid gap-3">
      {next.length > 0 && (
        <form action={statusAction} className="grid gap-2">
          <input type="hidden" name="jobId" value={job.id} />
          <label htmlFor={`ns-${job.id}`} className="text-xs font-bold uppercase text-charcoal-light">
            Update status
          </label>
          <select id={`ns-${job.id}`} name="newStatus" className="rounded-lg border border-sage-dark px-3 py-2.5">
            {next.map((o) => <option key={o.to} value={o.to}>{o.label}</option>)}
          </select>
          <label htmlFor={`nn-${job.id}`} className="text-xs font-bold uppercase text-charcoal-light">
            Note <span className="font-normal normal-case">(required to complete or report a problem)</span>
          </label>
          <input id={`nn-${job.id}`} name="note" maxLength={500}
            className="rounded-lg border border-sage-dark px-3 py-2.5" />
          <button disabled={statusPending}
            className="rounded-lg bg-forest px-5 py-3 font-bold text-white disabled:opacity-60">
            {statusPending ? "Updating…" : "Update"}
          </button>
          {statusState.error && <p role="alert" className="text-sm font-semibold text-red-700">{statusState.error}</p>}
          {statusState.ok && <p className="text-sm font-semibold text-emerald-700">Status updated.</p>}
        </form>
      )}
      <form action={noteAction} className="grid gap-2 border-t border-sage-dark pt-3">
        <input type="hidden" name="jobId" value={job.id} />
        <label htmlFor={`an-${job.id}`} className="text-xs font-bold uppercase text-charcoal-light">Add a team note</label>
        <input id={`an-${job.id}`} name="note" maxLength={500} required
          className="rounded-lg border border-sage-dark px-3 py-2.5" />
        <button disabled={notePending}
          className="w-fit rounded-lg border border-forest px-4 py-2 font-bold text-forest">
          Add note
        </button>
        {noteState.error && <p className="text-sm font-semibold text-red-700">{noteState.error}</p>}
        {noteState.ok && <p className="text-sm font-semibold text-emerald-700">Note added.</p>}
      </form>
    </div>
  );
}
