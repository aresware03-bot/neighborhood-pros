import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "@/lib/db";
import { safeLoad } from "@/lib/public-data";

// Prices/services are DB-driven and editable by admins; never cache at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with Neighborhood Pros.",
};

async function getContactChannel(): Promise<{ email: string | null; phone: string | null }> {
  const rows = await sql`SELECT value FROM business_settings WHERE key = 'contact_channel'`;
  const v = (rows[0]?.value ?? {}) as { email?: string; phone?: string };
  const clean = (s?: string) => (s && !s.startsWith("DEMO") ? s : null);
  return { email: clean(v.email), phone: clean(v.phone) };
}

export default async function ContactPage() {
  const contact = await safeLoad(getContactChannel, { email: null, phone: null });

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-black text-forest sm:text-4xl">Contact us</h1>
      <p className="mt-3 text-lg text-charcoal">
        Questions before booking? Want to check if we serve your street? We&apos;re
        happy to help.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-sage-dark bg-sage-light p-6">
          <h2 className="text-xl font-bold text-forest">Request an estimate</h2>
          <p className="mt-2 text-charcoal">
            The fastest way to get started. Tell us what you need and we&apos;ll
            follow up with a clear price.
          </p>
          <Link
            href="/estimate"
            className="mt-4 inline-block rounded-lg bg-forest px-5 py-3 font-bold text-white hover:bg-forest-light"
          >
            Request an estimate
          </Link>
        </div>

        <div className="rounded-2xl border border-sage-dark bg-white p-6">
          <h2 className="text-xl font-bold text-forest">Other questions</h2>
          {contact.email || contact.phone ? (
            <ul className="mt-2 space-y-2 text-charcoal">
              {contact.email && (
                <li>
                  Email:{" "}
                  <a className="font-bold text-forest underline" href={`mailto:${contact.email}`}>
                    {contact.email}
                  </a>
                </li>
              )}
              {contact.phone && (
                <li>
                  Phone:{" "}
                  <a className="font-bold text-forest underline" href={`tel:${contact.phone}`}>
                    {contact.phone}
                  </a>
                </li>
              )}
            </ul>
          ) : (
            <p className="mt-2 text-charcoal">
              Our direct contact details are being set up — for now, the{" "}
              <Link href="/estimate" className="font-bold text-forest underline">
                estimate form
              </Link>{" "}
              is the best way to reach us and we&apos;ll reply personally.
            </p>
          )}
          <p className="mt-3 text-sm text-charcoal-light">
            Check the{" "}
            <Link href="/faq" className="underline">FAQ</Link> — your question may
            already be answered there.
          </p>
        </div>
      </div>
    </div>
  );
}
