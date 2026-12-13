export interface CalendarJob {
  id: string;
  title: string;
  scheduled_date: string; // 'YYYY-MM-DD'
  start_window: string | null;
  status: string;
}

const STATUS_DOT: Record<string, string> = {
  Scheduled: "bg-sky-500",
  Assigned: "bg-indigo-500",
  Accepted: "bg-blue-500",
  "On the Way": "bg-amber-500",
  Arrived: "bg-amber-600",
  "In Progress": "bg-violet-500",
  Completed: "bg-emerald-500",
};

/**
 * Accessible month-grid calendar for the member portal.
 * All dates are local-date strings from the DB ('YYYY-MM-DD'); rendering is
 * purely string-based — no timezone conversion, so what the founder scheduled
 * is exactly what the member sees.
 */
export default function JobCalendar({
  jobs, year, month,
}: {
  jobs: CalendarJob[];
  year: number;
  month: number; // 1-12
}) {
  const first = new Date(year, month - 1, 1);
  const startOffset = first.getDay(); // 0=Sun
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthName = first.toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  const next = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 };

  const byDate: Record<string, CalendarJob[]> = {};
  for (const j of jobs) {
    (byDate[j.scheduled_date] ??= []).push(j);
  }

  const cells: Array<{ day: number | null; dateStr?: string }> = [];
  for (let i = 0; i < startOffset; i++) cells.push({ day: null });
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      dateStr: `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    });
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <a href={`/portal/schedule?y=${prev.y}&m=${prev.m}`}
          className="rounded-lg border border-sage-dark bg-white px-3 py-2 font-bold text-forest"
          aria-label={`Previous month, ${new Date(prev.y, prev.m - 1, 1).toLocaleString("en-US", { month: "long" })}`}>
          ←
        </a>
        <h2 className="text-lg font-bold text-forest" aria-live="polite">
          {monthName} {year}
        </h2>
        <a href={`/portal/schedule?y=${next.y}&m=${next.m}`}
          className="rounded-lg border border-sage-dark bg-white px-3 py-2 font-bold text-forest"
          aria-label={`Next month, ${new Date(next.y, next.m - 1, 1).toLocaleString("en-US", { month: "long" })}`}>
          →
        </a>
      </div>
      <table className="mt-3 w-full border-collapse" role="grid" aria-label={`Jobs in ${monthName} ${year}`}>
        <thead>
          <tr>
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <th key={i} scope="col" className="p-1 text-center text-xs font-bold text-charcoal-light">{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: Math.ceil(cells.length / 7) }, (_, w) => (
            <tr key={w}>
              {cells.slice(w * 7, w * 7 + 7).map((c, i) => {
                const dayJobs = c.dateStr ? (byDate[c.dateStr] ?? []) : [];
                return (
                  <td key={i} className="border border-sage-dark p-1 align-top"
                    aria-label={c.day && c.dateStr ? `${monthName} ${c.day}: ${(byDate[c.dateStr] ?? []).length ? dayJobs.map((j) => j.title).join(", ") : "no jobs"}` : undefined}>
                    {c.day && (
                      <>
                        <span className="text-xs text-charcoal-light">{c.day}</span>
                        {dayJobs.map((j) => (
                          <a key={j.id}
                            href={`/portal/my-jobs?id=${j.id}`}
                            className={`mt-0.5 block truncate rounded px-1 py-0.5 text-left text-[11px] font-bold text-white ${STATUS_DOT[j.status] ?? "bg-gray-400"}`}
                            title={`${j.title} ${j.start_window ?? ""} (${j.status})`}>
                            {j.title}
                          </a>
                        ))}
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
