import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedServices, safeLoad } from "@/lib/public-data";
import ServiceCard from "@/components/service-card";

// Prices/services are DB-driven and editable by admins; never cache at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Services",
  description:
    "Leaf and yard cleanup, basic car washing, porch and driveway sweeping, trash bin cleaning, and small outdoor odd jobs.",
};

export default async function ServicesPage() {
  const services = await safeLoad(getPublishedServices, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-black text-forest sm:text-4xl">Our services</h1>
      <p className="mt-3 max-w-2xl text-lg text-charcoal">
        Simple, safe outdoor tasks. For each service you get a clear estimate
        first, and we confirm the exact scope with you before starting.
      </p>

      {services.length > 0 ? (
        <div className="mt-8 grid gap-5">
          {services.map((s) => (
            <ServiceCard key={s.slug} service={s} />
          ))}
        </div>
      ) : (
        <p className="mt-8 rounded-xl bg-sage-light p-6 text-charcoal">
          Our service list is temporarily unavailable. Please{" "}
          <Link href="/contact" className="font-bold underline">contact us</Link>{" "}
          and we will tell you what we can help with.
        </p>
      )}

      <p className="mt-10 rounded-xl border border-sage-dark bg-white p-5 text-[15px] text-charcoal-light">
        <strong className="text-forest">What we don&apos;t do:</strong> roof or
        gutter work, electrical or plumbing work, hazardous-material handling,
        or work requiring tall ladders. We only take on tasks we can do safely.
      </p>
    </div>
  );
}
