"use client";

import { useActionState } from "react";
import { requestPasswordResetAction, performPasswordResetAction } from "@/lib/actions/auth-forms";

/** Password reset request screen (founder + member). Enumeration-safe. */
export function ForgotPassword({ accountType }: { accountType: "founder" | "member" }) {
  const [state, action, pending] = useActionState(requestPasswordResetAction, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="accountType" value={accountType} />
      {state.message && (
        <p role="status" className="rounded-lg bg-sage-light p-3 text-sm font-semibold text-forest">
          {state.message}
        </p>
      )}
      <div>
        <label htmlFor="reset-email" className="block text-sm font-bold text-forest">Account email</label>
        <input id="reset-email" name="email" type="email" required autoComplete="email"
          className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2.5" />
      </div>
      <button type="submit" disabled={pending}
        className="rounded-lg bg-forest px-6 py-3 font-bold text-white disabled:opacity-60">
        {pending ? "Sending…" : "Send reset link"}
      </button>
      <p className="text-xs text-charcoal-light">
        For security we can&apos;t confirm whether an account exists. Reset links
        expire after 30 minutes and can be used once.
      </p>
      <p className="text-xs font-semibold text-amber-800">
        Note: email delivery is not configured yet — an administrator must
        hand you the reset link until then.
      </p>
    </form>
  );
}

/** Set-a-new-password screen (consumes the one-time token from the URL). */
export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(performPasswordResetAction, {});
  if (state.done) {
    return (
      <p role="status" className="rounded-lg bg-emerald-50 p-4 font-semibold text-emerald-800">
        {state.message}
      </p>
    );
  }
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 font-semibold text-red-800">{state.error}</p>
      )}
      <div>
        <label htmlFor="new-password" className="block text-sm font-bold text-forest">
          New password <span className="font-normal text-charcoal-light">(minimum 12 characters)</span>
        </label>
        <input id="new-password" name="password" type="password" minLength={12} required
          autoComplete="new-password"
          className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2.5" />
      </div>
      <button type="submit" disabled={pending}
        className="rounded-lg bg-forest px-6 py-3 font-bold text-white disabled:opacity-60">
        {pending ? "Updating…" : "Set new password"}
      </button>
    </form>
  );
}
