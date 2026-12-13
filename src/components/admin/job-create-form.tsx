"use client";

import { useActionState } from "react";
import { createJob } from "@/lib/actions/jobs";

export function JobCreateFormClient({
  customers,
}: {
  customers: Array<{ id: string; full_name: string; service_address: string }>;
}) {
  const [state, action, pending] = useActionState(createJob, {});

  return (
    <details className="rounded-2xl border border-sage-dark bg-white">
      <summary className="cursor-pointer p-4 font-bold text-forest">+ Create a job</summary>
      <form action={action} className="grid gap-3 border-t border-sage-dark p-4">
        {state.error && <p role="alert" className="rounded bg-red-50 p-3 text-sm font-semibold text-red-800">{state.error}</p>}
        {state.ok && <p className="rounded bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Job created.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="customerId">Customer</label>
            <select id="customerId" name="customerId" required className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2">
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.full_name} — {c.service_address}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="title">Title</label>
            <input id="title" name="title" required maxLength={120} className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="scheduledDate">Scheduled date</label>
            <input id="scheduledDate" name="scheduledDate" type="date" className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="startWindow">Arrival window</label>
            <input id="startWindow" name="startWindow" placeholder="e.g. 9:00–11:00" maxLength={40}
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="approvedPrice">Approved price ($)</label>
            <input id="approvedPrice" name="approvedPrice" type="number" step="0.01" min="0" inputMode="decimal"
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="scope">Scope</label>
            <textarea id="scope" name="scope" rows={2} maxLength={1000}
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="customerInstructions">Customer instructions</label>
            <textarea id="customerInstructions" name="customerInstructions" rows={2} maxLength={500}
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="internalInstructions">Internal instructions (never shown to customer)</label>
            <textarea id="internalInstructions" name="internalInstructions" rows={2} maxLength={500}
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
          </div>
        </div>
        <button disabled={pending} className="w-fit rounded-lg bg-forest px-5 py-2.5 font-bold text-white disabled:opacity-60">
          {pending ? "Creating…" : "Create job"}
        </button>
      </form>
    </details>
  );
}
