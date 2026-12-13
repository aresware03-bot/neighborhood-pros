import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Section } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  await requireAdminPageLight();
  const items = await sql`SELECT a.id, a.title, a.body, a.audience,
    a.requires_acknowledgement, a.published_at, f.full_name AS author,
    (SELECT count(*) FROM announcement_acknowledgements aa WHERE aa.announcement_id = a.id) AS acks
    FROM announcements a JOIN founder_accounts f ON f.id = a.published_by
    ORDER BY a.published_at DESC LIMIT 30`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Announcements</h1>
      <Section title="Published">
        {items.length === 0 ? (
          <EmptyState title="No announcements" body="Team announcements appear here and in the member portal." />
        ) : (
          <ul className="space-y-3">
            {items.map((a) => (
              <li key={a.id} className="rounded-2xl border border-sage-dark bg-white p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-bold text-forest">{a.title}</p>
                  <span className="text-xs font-bold uppercase text-charcoal-light">
                    {a.audience === "all_members" ? "All members" : "Team"} ·{" "}
                    {a.requires_acknowledgement ? "ack required" : "fyi"} · {a.acks} acks
                  </span>
                </div>
                <p className="mt-1 text-sm">{a.body}</p>
                <p className="mt-1 text-xs text-charcoal-light">
                  {a.author} · {new Date(a.published_at).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

async function requireAdminPageLight() {
  const mod = await import("@/lib/auth/admin-guard");
  await mod.requirePagePermission("team.read");
}
