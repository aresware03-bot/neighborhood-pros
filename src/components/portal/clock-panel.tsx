"use client";

import { useActionState } from "react";
import { clock } from "@/lib/actions/member";

export default function ClockPanel({ active }: { active: { clock_in: string } | null }) {
  const [state, action, pending] = useActionState(clock, {});
  return (
    <form action={action} className="mt-4 rounded-2xl border border-sage-dark bg-white p-5 text-center">
      {state.error && <p role="alert" className="mb-2 rounded bg-red-50 p-3 text-sm font-semibold text-red-800">{state.error}</p>}
      {state.message && <p className="mb-2 rounded bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{state.message}</p>}
      {active ? (
        <>
          <p className="text-charcoal-light">Clocked in since</p>
          <p className="text-2xl font-black text-forest">
            {new Date(active.clock_in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
          <input type="hidden" name="action" value="out" />
          <button disabled={pending}
            className="mt-3 w-full rounded-lg border-2 border-forest px-5 py-3 font-bold text-forest disabled:opacity-60">
            {pending ? "…" : "Clock out"}
          </button>
        </>
      ) : (
        <>
          <p className="text-charcoal-light">Not clocked in</p>
          <input type="hidden" name="action" value="in" />
          <button disabled={pending}
            className="mt-3 w-full rounded-lg bg-forest px-5 py-3 font-bold text-white disabled:opacity-60">
            {pending ? "…" : "Clock in"}
          </button>
        </>
      )}
    </form>
  );
}
