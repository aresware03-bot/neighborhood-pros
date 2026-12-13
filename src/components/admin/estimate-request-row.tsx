"use client";

import { useActionState, useState } from "react";
import { updateEstimateStatus, linkRequestToCustomer } from "@/lib/actions/estimates";
import { StatusBadge } from "./ui";

type Request = {
  id: string;
  request_name: string;
  request_contact_method: string;
  request_contact_detail: string;
  service_address: string;
  requested_service: string;
  preferred_window: string | null;
  notes: string | null;
  status: string;
  created_at: string;
  customer_id: string | null;
  customer_name: string | null;
};

const STATUSES = ["New","Contacted","Needs More Information","Estimate Sent",
  "Approved","Declined","Converted to Job","Closed"];

export default function EstimateRequestRow({
  request, serviceNames,
}: {
  request: Request;
  serviceNames: string[];
}) {
  const [open, setOpen] = useState(false);
  const [statusState, statusAction, statusPending] = useActionState(updateEstimateStatus, {});
  const [linkState, linkAction, linkPending] = useActionState(linkRequestToCustomer, {});

  return (
    <li className="rounded-2xl border border-sage-dark bg-white">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left"
      >
        <div>
          <p className="font-bold text-forest">
            {request.request_name} — {request.requested_service}
          </p>
          <p className="text-sm text-charcoal-light">
            {new Date(request.created_at).toLocaleString()} · {request.service_address}
          </p>
        </div>
        <StatusBadge status={request.status} />
      </button>

      {open && (
        <div className="border-t border-sage-dark p-4 grid gap-4">
          <dl className="grid gap-1 text-sm sm:grid-cols-2">
            <div><dt className="font-bold">Contact ({request.request_contact_method})</dt>
              <dd>{request.request_contact_detail}</dd></div>
            <div><dt className="font-bold">Preferred window</dt>
              <dd>{request.preferred_window ?? "—"}</dd></div>
            <div className="sm:col-span-2"><dt className="font-bold">Notes</dt>
              <dd>{request.notes ?? "—"}</dd></div>
            <div><dt className="font-bold">Customer</dt>
              <dd>{request.customer_name ?? "Not linked"}</dd></div>
          </dl>

          {!request.customer_id && (
            <form action={linkAction} className="rounded-xl bg-sage-light p-4">
              <p className="text-sm font-bold text-forest">Link to a customer (creates one if new)</p>
              <input type="hidden" name="requestId" value={request.id} />
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <input name="customerName" placeholder="Customer name" required
                  defaultValue={request.request_name}
                  className="rounded-lg border border-sage-dark px-3 py-2" />
                <input name="customerEmail" type="email" placeholder="Email (or phone below)"
                  defaultValue={request.request_contact_method === "email" ? request.request_contact_detail : ""}
                  className="rounded-lg border border-sage-dark px-3 py-2" />
                <input name="customerPhone" placeholder="Phone (if no email)"
                  defaultValue={request.request_contact_method !== "email" ? request.request_contact_detail : ""}
                  className="rounded-lg border border-sage-dark px-3 py-2" />
                <input name="serviceAddress" placeholder="Service address" required
                  defaultValue={request.service_address}
                  className="rounded-lg border border-sage-dark px-3 py-2" />
              </div>
              {linkState.error && <p className="mt-2 text-sm font-semibold text-red-700">{linkState.error}</p>}
              {linkState.ok && <p className="mt-2 text-sm font-semibold text-emerald-700">Linked.</p>}
              <button disabled={linkPending}
                className="mt-2 rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                Save customer link
              </button>
            </form>
          )}

          <form action={statusAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="requestId" value={request.id} />
            <div>
              <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor={`st-${request.id}`}>
                Set status
              </label>
              <select id={`st-${request.id}`} name="status" defaultValue={request.status}
                className="rounded-lg border border-sage-dark px-3 py-2">
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="min-w-40 flex-1">
              <label className="block text-xs font-bold uppercase text-charcoal-light" htmlFor={`nt-${request.id}`}>
                Note (optional)
              </label>
              <input id={`nt-${request.id}`} name="note" maxLength={500}
                className="w-full rounded-lg border border-sage-dark px-3 py-2" />
            </div>
            <button disabled={statusPending}
              className="rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
              Update
            </button>
          </form>
          {statusState.error && <p className="text-sm font-semibold text-red-700">{statusState.error}</p>}
          {statusState.ok && <p className="text-sm font-semibold text-emerald-700">Status updated.</p>}
        </div>
      )}
    </li>
  );
}
