export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Assigned: "bg-indigo-100 text-indigo-800",
    Accepted: "bg-blue-100 text-blue-800",
    "On the Way": "bg-amber-100 text-amber-800",
    Arrived: "bg-amber-100 text-amber-800",
    "In Progress": "bg-violet-100 text-violet-800",
    Completed: "bg-emerald-100 text-emerald-800",
    "Needs Assistance": "bg-orange-100 text-orange-800",
    "Unable to Complete": "bg-red-100 text-red-800",
    Cancelled: "bg-gray-200 text-gray-700",
    draft: "bg-gray-200 text-gray-700",
    submitted: "bg-sky-100 text-sky-800",
    approved: "bg-emerald-100 text-emerald-800",
    needs_correction: "bg-amber-100 text-amber-800",
    rejected: "bg-red-100 text-red-800",
    pending: "bg-amber-100 text-amber-800",
  };
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${styles[status] ?? "bg-gray-200 text-gray-700"}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}
