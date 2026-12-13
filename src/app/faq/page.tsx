import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about estimates, scheduling, payment, cancellations, and preparation.",
};

const faqs: Array<[string, string]> = [
  ["How does an estimate work?",
   "Fill in the estimate form with what you need. A real person reviews it and follows up to confirm details, then gives you a clear written price. Estimates are free and there's no obligation."],
  ["Do I need to create an account?",
   "No. Just fill in the form and we'll contact you using your preferred method — email, phone, or text."],
  ["How is scheduling decided?",
   "After you approve an estimate, we agree on a day and arrival window that works for you. Priority may be given to scheduled plan visits, but every customer gets the same careful service."],
  ["What does 'starting at' pricing mean?",
   "It's the honest floor for a typical small job. Your actual price depends on size and condition of the area — and we always confirm the exact price with you before starting."],
  ["How do I pay?",
   "Payment is due after the job is completed. Your estimate will list the agreed amount; nothing is charged before work is done and you're satisfied."],
  ["What if I need to cancel or reschedule?",
   "Just let us know as early as you can — a quick call, text, or email is fine. There's no cancellation fee for estimate-only requests."],
  ["Do I need to prepare anything?",
   "For yard cleanup: please unlock gates and keep pets inside. For car washing: park where a hose can reach. For bin cleaning: leave bins out on the agreed day. That's it."],
  ["What won't you do?",
   "Roof or gutter work, electrical or plumbing work, hazardous materials, or anything requiring tall ladders. We only take on tasks we can do safely and well."],
  ["Which areas do you serve?",
   "Our local neighborhood and nearby communities. When you request an estimate, include your address and we'll confirm right away."],
];

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-black text-forest sm:text-4xl">
        Frequently asked questions
      </h1>
      <div className="mt-8 space-y-3">
        {faqs.map(([q, a]) => (
          <details
            key={q}
            className="group rounded-xl border border-sage-dark bg-sage-light p-5 open:bg-white"
          >
            <summary className="cursor-pointer list-none text-lg font-bold text-forest marker:hidden">
              <span aria-hidden className="mr-2 inline-block transition group-open:rotate-90">
                ▸
              </span>
              {q}
            </summary>
            <p className="mt-3 text-charcoal">{a}</p>
          </details>
        ))}
      </div>
      <p className="mt-8 text-charcoal">
        Didn&apos;t find your answer?{" "}
        <Link href="/contact" className="font-bold text-forest underline">
          Contact us
        </Link>{" "}
        and we&apos;ll help.
      </p>
    </div>
  );
}
