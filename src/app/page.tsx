import Link from "next/link";
import { getPublishedServices, getServiceArea, safeLoad } from "@/lib/public-data";
import ServiceCard from "@/components/service-card";

// Prices/services are DB-driven and editable by admins; never cache at build time.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const services = await safeLoad(getPublishedServices, []);
  const area = await safeLoad(getServiceArea, {
    area_description: "Our local neighborhood and nearby communities.",
    neighborhoods: [],
  });

  return (
    <>
      {/* Hero */}
      <section className="bg-forest text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-sage">
            Your neighborhood. Our help.
          </p>
          <h1 className="mt-3 max-w-2xl text-4xl font-black leading-tight sm:text-5xl">
            Simple outdoor help, from neighbors you can talk to.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-white/85">
            Leaf cleanup, car washing, sweeping, bin cleaning, and small odd
            jobs — done carefully, at a fair price, with a clear estimate
            before any work starts.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/estimate"
              className="rounded-lg bg-sage px-7 py-4 text-center text-lg font-bold text-forest hover:bg-sage-light"
            >
              Request a free estimate
            </Link>
            <Link
              href="/services"
              className="rounded-lg border-2 border-white/40 px-7 py-4 text-center text-lg font-bold text-white hover:bg-forest-light"
            >
              See what we do
            </Link>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-it-works" className="mx-auto max-w-6xl px-4 py-14">
        <h2 id="how-it-works" className="text-2xl font-bold text-forest sm:text-3xl">
          How it works
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            ["1", "Tell us what you need", "Fill in a short form — takes about two minutes. No account needed."],
            ["2", "Get a clear estimate", "We follow up personally and confirm the scope and price before anything is booked."],
            ["3", "We do the work", "Our team shows up on the agreed day and leaves your place tidy."],
          ].map(([n, title, body]) => (
            <li key={n} className="rounded-2xl border border-sage-dark bg-sage-light p-6">
              <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-forest text-lg font-black text-white">
                {n}
              </span>
              <h3 className="mt-3 text-lg font-bold text-forest">{title}</h3>
              <p className="mt-1 text-charcoal">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Featured services */}
      <section aria-labelledby="featured-services" className="mx-auto max-w-6xl px-4 pb-14">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="featured-services" className="text-2xl font-bold text-forest sm:text-3xl">
            What we help with
          </h2>
          <Link href="/services" className="font-bold text-forest underline hover:text-forest-light">
            All services →
          </Link>
        </div>
        {services.length > 0 ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {services.slice(0, 4).map((s) => (
              <ServiceCard key={s.slug} service={s} />
            ))}
          </div>
        ) : (
          <p className="mt-6 rounded-xl bg-sage-light p-6 text-charcoal">
            We are updating our service list right now — please{" "}
            <Link href="/contact" className="font-bold underline">contact us</Link>{" "}
            and we will tell you what we can help with.
          </p>
        )}
      </section>

      {/* Trust + service area */}
      <section aria-labelledby="trust" className="bg-sage">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:grid-cols-2">
          <div>
            <h2 id="trust" className="text-2xl font-bold text-forest">
              Straightforward and local
            </h2>
            <ul className="mt-4 space-y-3 text-charcoal">
              <li className="flex gap-2">
                <span aria-hidden className="text-forest">✓</span>
                A clear written estimate before any work is agreed.
              </li>
              <li className="flex gap-2">
                <span aria-hidden className="text-forest">✓</span>
                Plain pricing — published starting prices, no surprises.
              </li>
              <li className="flex gap-2">
                <span aria-hidden className="text-forest">✓</span>
                Real people: your request is reviewed by our team, not a bot.
              </li>
              <li className="flex gap-2">
                <span aria-hidden className="text-forest">✓</span>
                We only take on jobs we can do safely and well.
              </li>
            </ul>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-forest">Service area</h2>
            <p className="mt-4 text-charcoal">{area.area_description}</p>
            {area.neighborhoods.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {area.neighborhoods.map((n) => (
                  <li key={n} className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-forest">
                    {n}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-sm text-charcoal-light">
              Not sure if you are in our area? Ask us —{" "}
              <Link href="/contact" className="font-bold underline">we will confirm quickly</Link>.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
