"use client";

import { useActionState } from "react";
import { submitEstimateRequest, type EstimateFormState } from "@/lib/actions/estimate";

const initial: EstimateFormState = { ok: false, message: "" };

const inputClass =
  "mt-1 w-full rounded-lg border border-sage-dark bg-white px-4 py-3 text-base text-charcoal placeholder:text-charcoal-light/60";
const labelClass = "block text-base font-bold text-forest";
const errorClass = "mt-1 text-sm font-semibold text-red-700";

export default function EstimateForm({
  preselectedService,
}: {
  preselectedService?: string;
}) {
  const [state, action, pending] = useActionState(submitEstimateRequest, initial);

  if (state.ok) {
    return (
      <div role="status" className="rounded-2xl border border-forest bg-sage-light p-8 text-center">
        <p className="text-2xl font-bold text-forest">Thank you!</p>
        <p className="mt-3 text-lg text-charcoal">{state.message}</p>
        <p className="mt-4 text-sm text-charcoal-light">
          A confirmation email is not sent automatically — your request was
          recorded and our team follows up personally.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-5" noValidate={false}>
      {/* Honey-pot: hidden from humans; bots that fill it are silently dropped */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="companyUrl">Company URL</label>
        <input type="text" id="companyUrl" name="companyUrl" tabIndex={-1} autoComplete="off" />
      </div>

      {state.message && !state.ok && (
        <p role="alert" className="rounded-lg bg-red-50 p-4 font-semibold text-red-800">
          {state.message}
        </p>
      )}

      <div>
        <label className={labelClass} htmlFor="name">Your name</label>
        <input className={inputClass} id="name" name="name" type="text"
          autoComplete="name" required maxLength={100}
          aria-invalid={Boolean(state.errors?.name)}
          aria-describedby={state.errors?.name ? "name-error" : undefined} />
        {state.errors?.name && (
          <p id="name-error" className={errorClass}>{state.errors.name[0]}</p>
        )}
      </div>

      <fieldset>
        <legend className={labelClass}>How should we reach you?</legend>
        <div className="mt-2 flex flex-wrap gap-3">
          {[
            ["email", "Email"],
            ["phone", "Phone call"],
            ["text", "Text message"],
          ].map(([v, label], i) => (
            <label key={v} className="flex items-center gap-2 rounded-lg border border-sage-dark px-4 py-3 font-semibold">
              <input type="radio" name="contactMethod" value={v} defaultChecked={i === 0} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className={labelClass} htmlFor="contactDetail">
          Your email or phone number
        </label>
        <input className={inputClass} id="contactDetail" name="contactDetail" type="text"
          autoComplete="email" required
          aria-invalid={Boolean(state.errors?.contactDetail)}
          aria-describedby={state.errors?.contactDetail ? "cd-error" : undefined} />
        {state.errors?.contactDetail && (
          <p id="cd-error" className={errorClass}>{state.errors.contactDetail[0]}</p>
        )}
      </div>

      <div>
        <label className={labelClass} htmlFor="serviceAddress">Service address</label>
        <input className={inputClass} id="serviceAddress" name="serviceAddress" type="text"
          autoComplete="street-address" required
          aria-invalid={Boolean(state.errors?.serviceAddress)}
          aria-describedby={state.errors?.serviceAddress ? "addr-error" : undefined} />
        {state.errors?.serviceAddress && (
          <p id="addr-error" className={errorClass}>{state.errors.serviceAddress[0]}</p>
        )}
      </div>

      <div>
        <label className={labelClass} htmlFor="requestedService">What do you need help with?</label>
        <input className={inputClass} id="requestedService" name="requestedService" type="text"
          required maxLength={120} defaultValue={preselectedService ?? ""}
          aria-invalid={Boolean(state.errors?.requestedService)} />
        {state.errors?.requestedService && (
          <p className={errorClass}>{state.errors.requestedService[0]}</p>
        )}
      </div>

      <div>
        <label className={labelClass} htmlFor="preferredWindow">
          Preferred day/time <span className="font-normal text-charcoal-light">(optional)</span>
        </label>
        <input className={inputClass} id="preferredWindow" name="preferredWindow"
          type="text" placeholder="e.g. weekday mornings" maxLength={120} />
      </div>

      <div>
        <label className={labelClass} htmlFor="notes">
          Anything else we should know? <span className="font-normal text-charcoal-light">(optional)</span>
        </label>
        <textarea className={inputClass} id="notes" name="notes" rows={4} maxLength={1000} />
      </div>

      <div>
        <label className="flex items-start gap-3 text-[15px]">
          <input type="checkbox" name="consent" required className="mt-1 h-5 w-5" />
          <span>
            I agree that Neighborhood Pros may contact me about this request.
            We use your details only to respond — nothing else.{" "}
            {state.errors?.consent && (
              <strong className={errorClass}>{state.errors.consent[0]}</strong>
            )}
          </span>
        </label>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-forest px-7 py-4 text-lg font-bold text-white hover:bg-forest-light disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send my request"}
      </button>
    </form>
  );
}
