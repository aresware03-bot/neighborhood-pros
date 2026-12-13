"use client";

import React, { useActionState } from "react";
import { adminLoginAction, type LoginState } from "@/lib/actions/auth-forms";

export default function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  void searchParams; // expired flag is rendered by the layout notice below
  const [state, action, pending] = useActionState(adminLoginAction, {});

  const [expired, setExpired] = React.useState(false);
  React.useEffect(() => {
    setExpired(new URLSearchParams(window.location.search).get("expired") === "1");
  }, []);
  return (
    <div className="grid min-h-screen place-items-center bg-forest px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="text-2xl font-black text-forest">Founder sign in</h1>
        <p className="mt-1 text-sm text-charcoal-light">
          Authorized team members only. Accounts are created by invitation —
          there is no public registration.
        </p>
        {expired && (
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-800">
            Your session expired. Please sign in again.
          </p>
        )}
        <form action={action} className="mt-6 grid gap-4">
          {state.error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 font-semibold text-red-800">
              {state.error}
            </p>
          )}
          <div>
            <label htmlFor="email" className="block text-sm font-bold text-forest">Email</label>
            <input id="email" name="email" type="email" autoComplete="username" required
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2.5" />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-bold text-forest">Password</label>
            <input id="password" name="password" type="password"
              autoComplete="current-password" required
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2.5" />
          </div>
          <div>
            <label htmlFor="totpCode" className="block text-sm font-bold text-forest">
              Authenticator code <span className="font-normal text-charcoal-light">(if enrolled)</span>
            </label>
            <input id="totpCode" name="totpCode" inputMode="numeric" pattern="\d{6}"
              maxLength={6} autoComplete="one-time-code"
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2.5 tracking-[0.3em]" />
          </div>
          <button type="submit" disabled={pending}
            className="rounded-lg bg-forest px-6 py-3 font-bold text-white hover:bg-forest-light disabled:opacity-60">
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-4 text-sm">
          <a href="/admin/forgot-password" className="font-bold text-forest underline">Forgot your password?</a>
        </p>
      </div>
    </div>
  );
}
