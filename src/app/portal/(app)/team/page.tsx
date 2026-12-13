import { requireMemberPage } from "@/lib/auth/member-guard";
import { sql } from "@/lib/db";
import { EmptyState } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team" };

export default async function PortalTeamPage() {
  const m = await requireMemberPage();
  const announcements = await sql`
    SELECT a.title, a.body, a.published_at, a.requires_acknowledgement
    FROM announcements a
    WHERE a.audience = 'all_members' OR (a.audience = 'team' AND EXISTS (
      SELECT 1 FROM team_members tm WHERE tm.employee_id = ${m.employeeId} AND tm.team_id = a.team_id))
    ORDER BY a.published_at DESC LIMIT 10`;
  const team = await sql`
    SELECT e.full_name, e.role_title FROM team_members tm
    JOIN teams t ON t.id = tm.team_id
    JOIN team_members tm2 ON tm2.team_id = t.id
    JOIN employees e ON e.id = tm2.employee_id
    WHERE tm.employee_id = ${m.employeeId}
    GROUP BY e.id, e.full_name, e.role_title`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Team</h1>
      <h2 className="mt-4 text-lg font-bold text-forest">My team</h2>
      {team.length === 0 ? <p className="mt-1 text-charcoal-light">You&apos;re not assigned to a team yet.</p> : (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {team.map((t) => (
            <li key={t.full_name} className="rounded-xl border border-sage-dark bg-white p-3 text-sm">
              <p className="font-bold text-forest">{t.full_name}</p>
              <p className="text-charcoal-light">{t.role_title}</p>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mt-6 text-lg font-bold text-forest">Announcements</h2>
      {announcements.length === 0 ? <EmptyState title="No announcements" body="Team updates will appear here." /> : (
        <ul className="mt-2 space-y-2">
          {announcements.map((a) => (
            <li key={a.title} className="rounded-xl border border-sage-dark bg-white p-4">
              <p className="font-bold text-forest">{a.title}</p>
              <p className="mt-1 text-sm">{a.body}</p>
              <p className="mt-1 text-xs text-charcoal-light">{new Date(a.published_at).toLocaleString()}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
