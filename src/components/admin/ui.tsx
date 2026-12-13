import type { ReactNode } from "react";

export function Card({ title, value, hint, tone }: {
  title: string; value: string | number; hint?: string; tone?: "default" | "warning" | "good";
}) {
  const toneClass =
    tone === "warning" ? "border-amber-400 bg-amber-50"
    : tone === "good" ? "border-forest bg-sage-light"
    : "border-sage-dark bg-white";
  return (
    <div className={`rounded-2xl border p-5 ${toneClass}`}>
      <p className="text-sm font-semibold uppercase tracking-wide text-charcoal-light">{title}</p>
      <p className="mt-1 text-3xl font-black text-forest">{value}</p>
      {hint && <p className="mt-1 text-sm text-charcoal-light">{hint}</p>}
    </div>
  );
}

export function Section({ title, action, children }: {
  title: string; action?: ReactNode; children: ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-forest">{title}</h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-sage-dark bg-sage-light p-10 text-center">
      <p className="font-bold text-forest">{title}</p>
      <p className="mt-1 text-charcoal-light">{body}</p>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    New: "bg-blue-100 text-blue-800",
    Contacted: "bg-sky-100 text-sky-800",
    "Needs More Information": "bg-amber-100 text-amber-800",
    "Estimate Sent": "bg-violet-100 text-violet-800",
    Approved: "bg-emerald-100 text-emerald-800",
    Declined: "bg-red-100 text-red-800",
    "Converted to Job": "bg-forest text-white",
    Closed: "bg-gray-200 text-gray-700",
    Draft: "bg-gray-200 text-gray-700",
    Scheduled: "bg-sky-100 text-sky-800",
    Assigned: "bg-indigo-100 text-indigo-800",
    Accepted: "bg-blue-100 text-blue-800",
    "On the Way": "bg-amber-100 text-amber-800",
    Arrived: "bg-amber-100 text-amber-800",
    "In Progress": "bg-violet-100 text-violet-800",
    Completed: "bg-emerald-100 text-emerald-800",
    "Needs Assistance": "bg-orange-100 text-orange-800",
    "Unable to Complete": "bg-red-100 text-red-800",
    Cancelled: "bg-gray-200 text-gray-700",
  };
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${styles[status] ?? "bg-gray-200 text-gray-700"}`}>
      {status}
    </span>
  );
}

/** Confirmation wrapper for destructive buttons (client-side confirm dialog). */
export function ConfirmButton({
  confirmText, label, className,
}: {
  confirmText: string; label: string; className?: string;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {label}
    </button>
  );
}

export function Money({ cents }: { cents: number | null }) {
  if (cents === null) return <span className="text-charcoal-light">—</span>;
  return <span>${(cents / 100).toFixed(2)}</span>;
}
