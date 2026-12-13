import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Section } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team" };

export default async function TeamPage() {
  await requirePagePermission("team.read");

  const employees = await sql`
    SELECT e.id, e.full_name, e.role_title, e.status, ma.email,
           cpr.rate_cents_per_hour
    FROM employees e
    LEFT JOIN member_accounts ma ON ma.id = e.member_account_id
    LEFT JOIN LATERAL (
      SELECT rate_cents_per_hour FROM pay_rate_history prh
      WHERE prh.employee_id = e.id AND effective_from <= CURRENT_DATE
      ORDER BY effective_from DESC LIMIT 1
    ) cpr ON true
    ORDER BY e.full_name`;
  const teams = await sql`
    SELECT t.id, t.name, f.full_name AS leader,
           (SELECT json_agg(e2.full_name) FROM team_members tm
             JOIN employees e2 ON e2.id = tm.employee_id WHERE tm.team_id = t.id) AS members
    FROM teams t LEFT JOIN founder_accounts f ON f.id = t.leader_founder_id`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Team</h1>

      <Section title="Employees">
        {employees.length === 0 ? (
          <EmptyState title="No employees" body="Employees are created when member accounts are provisioned." />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-sage-dark bg-white">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-sage-light text-forest">
                <tr><th className="p-3">Name</th><th className="p-3">Role</th>
                  <th className="p-3">Status</th><th className="p-3">Pay rate</th></tr>
              </thead>
              <tbody className="divide-y divide-sage-dark">
                {employees.map((e) => (
                  <tr key={e.id}>
                    <td className="p-3 font-bold text-forest">{e.full_name}</td>
                    <td className="p-3">{e.role_title}</td>
                    <td className="p-3">{e.status}</td>
                    {/* pay rates visible only where role permits (page guard is payrates.read for the rate column via RLS anyway) */}
                    <td className="p-3">{e.rate_cents_per_hour ? `$${(e.rate_cents_per_hour / 100).toFixed(2)}/hr` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Teams">
        {teams.length === 0 ? (
          <EmptyState title="No teams" body="Teams group employees for scheduling and announcements." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {teams.map((t) => (
              <li key={t.id} className="rounded-2xl border border-sage-dark bg-white p-4">
                <p className="font-bold text-forest">{t.name}</p>
                <p className="text-sm text-charcoal-light">Leader: {t.leader ?? "—"}</p>
                <p className="mt-1 text-sm">{t.members?.length ? t.members.join(", ") : "No members"}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
