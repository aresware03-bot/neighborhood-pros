import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Section } from "@/components/admin/ui";
import SettingsForms from "@/components/admin/settings-forms";
import { getFounderMfa, generateTotpSecret, provisionUri } from "@/lib/auth/totp";
import MfaEnrollment from "@/components/admin/mfa-enrollment";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requirePagePermission("settings.manage");

  const settings = await sql`SELECT key, value, updated_at FROM business_settings ORDER BY key`;
  const area = await sql`SELECT area_description, neighborhoods FROM service_area_settings WHERE id = 1`;
  const services = await sql`SELECT s.id, s.name, s.is_active,
    p.price_cents, p.price_type FROM services s
    LEFT JOIN LATERAL (SELECT price_cents, price_type FROM service_prices sp
      WHERE sp.service_id = s.id AND archived_at IS NULL
      ORDER BY effective_from DESC LIMIT 1) p ON true
    ORDER BY s.display_order`;
  const audit = await sql`SELECT a.action, a.entity_type, a.created_at, f.full_name
    FROM audit_logs a LEFT JOIN founder_accounts f ON f.id = a.actor_id
    ORDER BY a.created_at DESC LIMIT 30`;

  const mfa = await getFounderMfa(ctx.accountId);
  const freshSecret = mfa.secret ?? generateTotpSecret();
  const showEnrollment = !mfa.totpEnabled;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Settings</h1>

      <SettingsForms
        settings={JSON.parse(JSON.stringify(settings))}
        area={JSON.parse(JSON.stringify(area[0] ?? { area_description: "", neighborhoods: [] }))}
        services={JSON.parse(JSON.stringify(services))}
      />

      <Section title="Two-factor authentication (your account)">
        {showEnrollment ? (
          <MfaEnrollment
            accountId={ctx.accountId}
            secret={freshSecret}
            uri={provisionUri(freshSecret, ctx.accountId.slice(0, 8))}
          />
        ) : (
          <p className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 font-semibold text-emerald-800">
            TOTP two-factor authentication is enabled on your account.
          </p>
        )}
      </Section>

      <Section title="Audit log (latest 30)">
        {audit.length === 0 ? <EmptyState title="No entries" body="—" /> : (
          <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white text-sm">
            {audit.map((a, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 p-3">
                <span className="font-semibold">{a.action} <span className="text-charcoal-light">({a.entity_type})</span></span>
                <span className="text-charcoal-light">{a.full_name ?? "system"} · {new Date(a.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
