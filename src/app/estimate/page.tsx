import type { Metadata } from "next";
import { getPublishedServices, safeLoad } from "@/lib/public-data";
import EstimateForm from "@/components/estimate-form";

export const metadata: Metadata = {
  title: "Request an Estimate",
  description: "Tell us what you need — we'll follow up with a clear, free estimate.",
};

export default async function EstimatePage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const sp = await searchParams;
  const services = await safeLoad(getPublishedServices, []);
  // Only accept a preselection that matches a real published service name.
  const preselected = services.find((s) => s.name === sp.service)?.name;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-black text-forest sm:text-4xl">
        Request a free estimate
      </h1>
      <p className="mt-3 text-lg text-charcoal">
        Two minutes, no account needed. We review every request personally and
        confirm the price with you before anything is booked.
      </p>
      <div className="mt-8">
        <EstimateForm preselectedService={preselected} />
      </div>
    </div>
  );
}
