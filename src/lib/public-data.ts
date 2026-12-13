import { sql } from "@/lib/db";

/**
 * Public-site data reads. ONLY published/active rows, ONLY public columns.
 * Every query here is reviewed for data minimization — no customer, employee,
 * financial, or founder data may ever be selected in this module.
 */

export interface PublicService {
  slug: string;
  name: string;
  description: string;
  includes: string[];
  excludes: string[];
  priceLabel: string;
  priceType: "starting_at" | "custom_quote";
}

export async function getPublishedServices(): Promise<PublicService[]> {
  const rows = await sql`
    SELECT s.slug, s.name, s.description, s.includes, s.excludes,
           p.price_cents, p.price_type
    FROM services s
    JOIN LATERAL (
      SELECT price_cents, price_type FROM service_prices sp
      WHERE sp.service_id = s.id AND sp.archived_at IS NULL
      ORDER BY sp.effective_from DESC LIMIT 1
    ) p ON true
    WHERE s.is_active
    ORDER BY s.display_order`;
  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    description: r.description,
    includes: r.includes,
    excludes: r.excludes,
    priceType: r.price_type,
    priceLabel:
      r.price_type === "custom_quote"
        ? "Custom quote"
        : `Starting at $${(r.price_cents / 100).toFixed(0)}`,
  }));
}

export async function getServiceArea(): Promise<{
  area_description: string;
  neighborhoods: string[];
}> {
  const rows = await sql`
    SELECT area_description, neighborhoods FROM service_area_settings WHERE id = 1`;
  const r = rows[0];
  return {
    area_description: r?.area_description ?? "Our local neighborhood.",
    neighborhoods: (r?.neighborhoods as string[]) ?? [],
  };
}

/** Wrapper for pages that must render even when the database is unreachable. */
export async function safeLoad<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.error("[public-data] database unavailable:", err instanceof Error ? err.message : err);
    return fallback;
  }
}
