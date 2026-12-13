import Link from "next/link";

export default function SiteFooter() {
  return (
    <footer className="mt-16 bg-charcoal text-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2">
        <div>
          <p className="text-lg font-bold">Neighborhood Pros</p>
          <p className="mt-1 text-white/80">Your neighborhood. Our help.</p>
          <p className="mt-4 max-w-sm text-sm text-white/70">
            A local neighborhood service business. We help with simple outdoor
            tasks so your place stays tidy and welcoming.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="space-y-1 text-sm">
            {[
              ["/services", "Services"],
              ["/pricing", "Pricing"],
              ["/faq", "Frequently asked questions"],
              ["/contact", "Contact us"],
              ["/estimate", "Request an estimate"],
            ].map(([href, label]) => (
              <li key={href}>
                <Link className="rounded px-1 py-1 text-white/80 hover:text-white" href={href}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="mx-auto max-w-6xl border-t border-white/15 px-4 py-4 text-xs text-white/60">
        <p>
          Neighborhood Pros is a locally run business. We are happy to answer
          questions before you book anything — request an estimate and we will
          follow up personally.
        </p>
      </div>
    </footer>
  );
}
