import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedServices, getServiceArea, safeLoad } from "@/lib/public-data";

// Prices/services are DB-driven and editable by admins; never cache at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Clear starting prices for every service. Custom quotes for anything unique.",
};

export default async function PricingPage() {
  const services = await safeLoad(getPublishedServices, []);
  const area = await safeLoad(getServiceArea, {
    area_description: "Our local neighborhood and nearby communities.",
    neighborhoods: [],
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-black text-forest sm:text-4xl">Pricing</h1>
      <p className="mt-3 max-w-2xl text-lg text-charcoal">
        Every job starts with a free estimate. The prices below are honest
        starting points — your exact price depends on the size of the job, and
        we always confirm it with you before any work is booked.
      </p>

      {services.length > 0 ? (
        <ul className="mt-8 divide-y divide-sage-dark overflow-hidden rounded-2xl border border-sage-dark">
          {services.map((s) => (
            <li key={s.slug} className="flex flex-wrap items-center justify-between gap-3 bg-white p-5">
              <div>
                <h2 className="text-lg font-bold text-forest">{s.name}</h2>
                <p className="text-[15px] text-charcoal-light">{s.description}</p>
              </div>
              <p className="rounded-full bg-forest px-4 py-2 text-base font-bold text-white">
                {s.priceLabel}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 rounded-xl bg-sage-light p-6 text-charcoal">
          Our price list is temporarily unavailable — please{" "}
          <Link href="/contact" className="font-bold underline">contact us</Link>{" "}
          for current pricing.
        </p>
      )}

      <div className="mt-8 rounded-2xl bg-sage-light p-6">
        <h2 className="text-xl font-bold text-forest">Good to know</h2>
        <ul className="mt-3 space-y-2 text-[15px] text-charcoal">
          <li>• Estimates are free and there is no obligation.</li>
          <li>• Payment is due after the job is done to your satisfaction.</li>
          <li>• Larger or unusual jobs get a custom quote.</li>
          <li>• We operate in: {area.area_description}</li>
        </ul>
        <Link
          href="/estimate"
          className="mt-5 inline-block rounded-lg bg-forest px-6 py-3 font-bold text-white hover:bg-forest-light"
        >
          Request your free estimate
        </Link>
      </div>
    </div>
  );
}
