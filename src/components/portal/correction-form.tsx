"use client";

import { useActionState } from "react";
import { requestTimeCorrection } from "@/lib/actions/member";

export default function CorrectionForm({ entryId }: { entryId: string }) {
  const [state, action, pending] = useActionState(requestTimeCorrection, {});
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm font-bold text-forest">Request a correction</summary>
      <form action={action} className="mt-2 grid gap-2">
        <input type="hidden" name="entryId" value={entryId} />
        <label htmlFor={`cr-${entryId}`} className="text-xs font-bold uppercase text-charcoal-light">
          What&apos;s wrong with this entry?
        </label>
        <input id={`cr-${entryId}`} name="reason" required maxLength={300}
          placeholder="e.g. forgot to log my 30-minute break"
          className="rounded-lg border border-sage-dark px-3 py-2" />
        <label htmlFor={`cb-${entryId}`} className="text-xs font-bold uppercase text-charcoal-light">
          Correct break minutes (optional)
        </label>
        <input id={`cb-${entryId}`} name="correctedBreak" type="number" min="0" max="240"
          className="w-28 rounded-lg border border-sage-dark px-3 py-2" />
        <button disabled={pending}
          className="w-fit rounded-lg border border-forest px-4 py-2 font-bold text-forest disabled:opacity-60">
          Submit correction request
        </button>
        {state.error && <p className="text-sm font-semibold text-red-700">{state.error}</p>}
        {state.ok && <p className="text-sm font-semibold text-emerald-700">Sent to your manager.</p>}
      </form>
    </details>
  );
}
