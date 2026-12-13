import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Section } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feedback" };

export default async function FeedbackPage() {
  await requirePagePermission("feedback.manage");
  const feedback = await sql`SELECT f.id, f.rating, f.comment, f.created_at,
    c.full_name FROM feedback f LEFT JOIN customers c ON c.id = f.customer_id
    ORDER BY f.created_at DESC LIMIT 20`;
  const complaints = await sql`SELECT cm.id, cm.description, cm.status, cm.created_at,
    c.full_name FROM complaints cm JOIN customers c ON c.id = cm.customer_id
    ORDER BY cm.created_at DESC LIMIT 20`;
  const testimonials = await sql`SELECT t.id, t.quote, t.attribution_name, t.is_approved
    FROM testimonials t ORDER BY t.created_at DESC LIMIT 20`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Feedback & reviews</h1>
      <p className="mt-1 text-sm text-charcoal-light">
        Testimonials are only published with explicit customer permission and
        approval. We never fabricate reviews.
      </p>
      <div className="grid gap-6 sm:grid-cols-2">
        <Section title="Feedback">
          {feedback.length === 0 ? <EmptyState title="No feedback" body="—" /> : (
            <ul className="space-y-2">
              {feedback.map((f) => (
                <li key={f.id} className="rounded-xl border border-sage-dark bg-white p-3 text-sm">
                  <span className="font-bold text-forest">{f.full_name ?? "Anonymous"}</span>
                  {" · "}{f.rating ? `${f.rating}/5` : "no rating"}
                  <p className="mt-1">{f.comment}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Complaints">
          {complaints.length === 0 ? <EmptyState title="No complaints" body="—" /> : (
            <ul className="space-y-2">
              {complaints.map((c) => (
                <li key={c.id} className="rounded-xl border border-sage-dark bg-white p-3 text-sm">
                  <span className="font-bold text-forest">{c.full_name}</span>
                  {" · "}{c.status}
                  <p className="mt-1">{c.description}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <Section title="Testimonials (approval required before publishing)">
        {testimonials.length === 0 ? <EmptyState title="No testimonials" body="Only real, permissioned quotes allowed." /> : (
          <ul className="space-y-2">
            {testimonials.map((t) => (
              <li key={t.id} className="rounded-xl border border-sage-dark bg-white p-3 text-sm">
                <span className={t.is_approved ? "font-bold text-emerald-700" : "font-bold text-amber-700"}>
                  {t.is_approved ? "Approved" : "Pending approval"}
                </span>
                <p className="mt-1 italic">“{t.quote}” — {t.attribution_name}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
