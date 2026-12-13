import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About",
  description: "A neighborhood-focused service approach: clear estimates, careful work, fair prices.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-black text-forest sm:text-4xl">About Neighborhood Pros</h1>

      <div className="mt-6 space-y-5 text-lg text-charcoal">
        <p>
          Neighborhood Pros exists for a simple reason: everyone wants a tidy
          place, but not everyone has the time, energy, or ability to keep on
          top of outdoor chores. We are your neighbors — we take care of the
          raking, washing, and sweeping so you don&apos;t have to.
        </p>
        <h2 className="pt-2 text-2xl font-bold text-forest">How we work</h2>
        <ul className="space-y-3">
          <li>
            <strong>Clear estimates first.</strong> You tell us what you need;
            we confirm the scope and price in plain language before anything is
            booked. No work starts without your approval.
          </li>
          <li>
            <strong>Small, safe, and done well.</strong> We deliberately focus
            on straightforward outdoor tasks — and we politely decline anything
            unsafe or outside what we can do well.
          </li>
          <li>
            <strong>Respect for your home.</strong> We treat every property
            like it belongs to a neighbor — because it does.
          </li>
        </ul>
        <h2 className="pt-2 text-2xl font-bold text-forest">What we won&apos;t do</h2>
        <p>
          We don&apos;t take on roof or gutter work, electrical or plumbing
          work, hazardous materials, or anything requiring tall ladders. If a
          job needs licensed professionals, we will tell you honestly rather
          than pretend otherwise.
        </p>
        <p className="rounded-xl bg-sage-light p-5 text-base">
          We are a new, small, locally run business. We don&apos;t make big
          claims about ourselves — we&apos;d rather earn your trust with one
          well-done job at a time.
        </p>
      </div>

      <Link
        href="/estimate"
        className="mt-8 inline-block rounded-lg bg-forest px-6 py-3 font-bold text-white hover:bg-forest-light"
      >
        Request an estimate
      </Link>
    </div>
  );
}
