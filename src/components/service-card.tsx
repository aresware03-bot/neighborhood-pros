import Link from "next/link";
import type { PublicService } from "@/lib/public-data";

export default function ServiceCard({ service }: { service: PublicService }) {
  return (
    <article className="flex flex-col rounded-2xl border border-sage-dark bg-sage-light p-6">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xl font-bold text-forest">{service.name}</h3>
        <p className="whitespace-nowrap rounded-full bg-forest px-3 py-1 text-sm font-bold text-white">
          {service.priceLabel}
        </p>
      </div>
      <p className="mt-3 text-charcoal">{service.description}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <h4 className="text-sm font-bold uppercase tracking-wide text-forest">
            What is included
          </h4>
          <ul className="mt-2 space-y-1 text-[15px]">
            {service.includes.map((i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className="text-forest">✓</span> {i}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-bold uppercase tracking-wide text-charcoal-light">
            Not included
          </h4>
          <ul className="mt-2 space-y-1 text-[15px] text-charcoal-light">
            {service.excludes.map((e) => (
              <li key={e} className="flex gap-2">
                <span aria-hidden>—</span> {e}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Link
        href={`/estimate?service=${encodeURIComponent(service.name)}`}
        className="mt-6 inline-flex w-fit items-center rounded-lg bg-forest px-5 py-3 text-base font-bold text-white hover:bg-forest-light"
      >
        Request an estimate
      </Link>
    </article>
  );
}
