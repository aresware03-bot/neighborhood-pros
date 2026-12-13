"use client";

import { useActionState } from "react";
import { recordPayment } from "@/lib/actions/finance";

export default function PaymentRecordForm({
  customers,
}: {
  customers: Array<{ id: string; full_name: string }>;
}) {
  const [state, action, pending] = useActionState(recordPayment, {});
  return (
    <form action={action} className="rounded-2xl border border-sage-dark bg-white p-4">
      {state.error && <p role="alert" className="mb-2 rounded bg-red-50 p-3 text-sm font-semibold text-red-800">{state.error}</p>}
      {state.ok && <p className="mb-2 rounded bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Payment recorded.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="customerId">Customer</label>
          <select id="customerId" name="customerId" required
            className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2">
            {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="amount">Amount ($)</label>
          <input id="amount" name="amount" type="number" step="0.01" min="0.01" required
            className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor="note">Reference / note</label>
          <input id="note" name="note" maxLength={200} placeholder="e.g. cash, check #123"
            className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
        </div>
      </div>
      <button disabled={pending}
        className="mt-3 rounded-lg bg-forest px-5 py-2.5 font-bold text-white disabled:opacity-60">
        {pending ? "Recording…" : "Record payment"}
      </button>
    </form>
  );
}
