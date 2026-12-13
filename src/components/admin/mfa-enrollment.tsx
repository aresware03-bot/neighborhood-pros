"use client";

import { useActionState } from "react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { enableTotpAction } from "@/lib/actions/mfa";

export default function MfaEnrollment({ accountId, secret, uri }: {
  accountId: string; secret: string; uri: string;
}) {
  const [state, action, pending] = useActionState(enableTotpAction, {});
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    QRCode.toDataURL(uri, { width: 180 }).then(setQr).catch(() => setQr(null));
  }, [uri]);

  return (
    <div className="rounded-2xl border border-sage-dark bg-white p-5">
      <p className="font-bold text-forest">Set up two-factor authentication</p>
      <p className="mt-1 text-sm text-charcoal">
        Scan with your authenticator app (or add the key manually), then enter
        the 6-digit code to confirm.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        {qr && <img src={qr} alt="QR code for authenticator app" className="rounded" width={160} height={160} />}
        <code className="rounded bg-sage-light px-2 py-1 text-sm">{secret}</code>
      </div>
      <form action={action} className="mt-4 flex items-end gap-2">
        <input type="hidden" name="accountId" value={accountId} />
        <input type="hidden" name="secret" value={secret} />
        <div>
          <label htmlFor="totpConfirm" className="block text-xs font-bold uppercase text-charcoal-light">6-digit code</label>
          <input id="totpConfirm" name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} required
            className="w-32 rounded-lg border border-sage-dark px-3 py-2 tracking-[0.2em]" />
        </div>
        <button disabled={pending} className="rounded-lg bg-forest px-4 py-2.5 font-bold text-white disabled:opacity-60">
          {pending ? "Verifying…" : "Enable"}
        </button>
      </form>
      {state.error && <p className="mt-2 text-sm font-semibold text-red-700">{state.error}</p>}
      {state.ok && <p className="mt-2 text-sm font-semibold text-emerald-700">Two-factor authentication enabled.</p>}
    </div>
  );
}
