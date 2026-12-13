"use client";

import { useActionState } from "react";
import { assignJob, cancelJob, changeJobPrice } from "@/lib/actions/jobs";
import { StatusBadge, ConfirmButton, Money } from "./ui";

type Job = {
  id: string; job_number: number; title: string; status: string;
  scheduled_date: string | null; start_window: string | null;
  approved_price_cents: number | null; service_address: string;
  customer_name: string; assignees: string[] | null;
};

export default function JobRow({ job, employees }: {
  job: Job;
  employees: Array<{ id: string; full_name: string }>;
}) {
  const [assignState, assignAction, assignPending] = useActionState(assignJob, {});
  const [cancelState, cancelAction, cancelPending] = useActionState(cancelJob, {});
  const [priceState, priceAction, pricePending] = useActionState(changeJobPrice, {});

  return (
    <li className="rounded-2xl border border-sage-dark bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 p-4">
        <div>
          <p className="font-bold text-forest">
            #{job.job_number} — {job.title}
          </p>
          <p className="text-sm text-charcoal-light">
            {job.customer_name} · {job.service_address}
            {job.scheduled_date ? ` · ${job.scheduled_date} ${job.start_window ?? ""}` : ""}
          </p>
          <p className="text-sm text-charcoal-light">
            {job.assignees?.length ? `Assigned: ${job.assignees.join(", ")}` : "Unassigned"}
            {" · "}Approved: <Money cents={job.approved_price_cents} />
          </p>
        </div>
        <StatusBadge status={job.status} />
      </div>

      <details className="border-t border-sage-dark">
        <summary className="cursor-pointer px-4 py-2 text-sm font-bold text-forest">Manage</summary>
        <div className="grid gap-4 p-4">
          <form action={assignAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="jobId" value={job.id} />
            <fieldset>
              <legend className="text-xs font-bold uppercase text-charcoal-light">Assign team</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {employees.map((e) => (
                  <label key={e.id} className="flex items-center gap-1.5 rounded border border-sage-dark px-2.5 py-1.5 text-sm font-semibold">
                    <input type="checkbox" name="employeeIds" value={e.id} /> {e.full_name}
                  </label>
                ))}
              </div>
            </fieldset>
            <button disabled={assignPending || employees.length === 0}
              className="rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
              {assignPending ? "Assigning…" : "Assign"}
            </button>
          </form>
          {assignState.error && <p className="text-sm font-semibold text-red-700">{assignState.error}</p>}
          {assignState.ok && <p className="text-sm font-semibold text-emerald-700">Assigned — members notified.</p>}

          <form action={priceAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="jobId" value={job.id} />
            <div>
              <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor={`np-${job.id}`}>Change approved price ($)</label>
              <input id={`np-${job.id}`} name="newPrice" type="number" step="0.01" min="0" required
                defaultValue={job.approved_price_cents !== null ? (job.approved_price_cents / 100).toFixed(2) : ""}
                className="rounded-lg border border-sage-dark px-3 py-2" />
            </div>
            <div className="min-w-48 flex-1">
              <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor={`pr-${job.id}`}>Reason (required, audited)</label>
              <input id={`pr-${job.id}`} name="reason" required maxLength={300}
                placeholder="e.g. customer approved added scope on 5/12"
                className="w-full rounded-lg border border-sage-dark px-3 py-2" />
            </div>
            <button disabled={pricePending} className="rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
              Update price
            </button>
          </form>
          {priceState.ok && <p className="text-sm font-semibold text-emerald-700">Price updated and audited.</p>}

          {!["Completed", "Cancelled"].includes(job.status) && (
            <form action={cancelAction}>
              <input type="hidden" name="jobId" value={job.id} />
              <ConfirmButton
                confirmText={`Cancel job #${job.job_number} (${job.title})? This is recorded and cannot be undone.`}
                label="Cancel job"
                className="rounded-lg border-2 border-red-600 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50"
              />
            </form>
          )}
          {cancelState.error && <p className="text-sm font-semibold text-red-700">{cancelState.error}</p>}
        </div>
      </details>
    </li>
  );
}
