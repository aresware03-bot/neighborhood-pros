"use client";

import { useActionState } from "react";
import { setAvailability, requestTimeOff } from "@/lib/actions/member";

export function AvailabilityForm() {
  const [state, action, pending] = useActionState(setAvailability, {});
  return (
    <details className="mt-3 rounded-xl border border-sage-dark bg-white p-4">
      <summary className="cursor-pointer font-bold text-forest">+ Add availability</summary>
      <form action={action} className="mt-3 grid gap-2">
        <label htmlFor="weekday" className="text-xs font-bold uppercase text-charcoal-light">Day</label>
        <select id="weekday" name="weekday" className="rounded-lg border border-sage-dark px-3 py-2">
          {["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].map((d, i) => (
            <option key={d} value={i}>{d}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <div>
            <label htmlFor="from" className="text-xs font-bold uppercase text-charcoal-light">From</label>
            <input id="from" name="from" type="time" required defaultValue="09:00"
              className="rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <div>
            <label htmlFor="to" className="text-xs font-bold uppercase text-charcoal-light">To</label>
            <input id="to" name="to" type="time" required defaultValue="17:00"
              className="rounded-lg border border-sage-dark px-3 py-2" />
          </div>
        </div>
        <button disabled={pending} className="w-fit rounded-lg bg-forest px-4 py-2 font-bold text-white disabled:opacity-60">
          Add
        </button>
        {state.error && <p className="text-sm font-semibold text-red-700">{state.error}</p>}
        {state.ok && <p className="text-sm font-semibold text-emerald-700">Saved.</p>}
      </form>
    </details>
  );
}

export function TimeOffForm() {
  const [state, action, pending] = useActionState(requestTimeOff, {});
  return (
    <details className="mt-3 rounded-xl border border-sage-dark bg-white p-4">
      <summary className="cursor-pointer font-bold text-forest">+ Request time off</summary>
      <form action={action} className="mt-3 grid gap-2">
        <div className="flex gap-2">
          <div>
            <label htmlFor="startDate" className="text-xs font-bold uppercase text-charcoal-light">From</label>
            <input id="startDate" name="startDate" type="date" required
              className="rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <div>
            <label htmlFor="endDate" className="text-xs font-bold uppercase text-charcoal-light">To</label>
            <input id="endDate" name="endDate" type="date" required
              className="rounded-lg border border-sage-dark px-3 py-2" />
          </div>
        </div>
        <label htmlFor="reason" className="text-xs font-bold uppercase text-charcoal-light">Reason</label>
        <input id="reason" name="reason" required maxLength={300}
          className="rounded-lg border border-sage-dark px-3 py-2" />
        <button disabled={pending} className="w-fit rounded-lg bg-forest px-4 py-2 font-bold text-white disabled:opacity-60">
          Request (manager approves)
        </button>
        {state.error && <p className="text-sm font-semibold text-red-700">{state.error}</p>}
        {state.ok && <p className="text-sm font-semibold text-emerald-700">Request sent — pending until a manager decides.</p>}
      </form>
    </details>
  );
}
