import Link from "next/link";

const links = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Services" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

export default function SiteNav() {
  return (
    <header className="bg-forest text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 rounded px-1 py-1 font-bold tracking-wide">
          <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-sage text-lg font-black text-forest">
            NP
          </span>
          <span className="text-lg leading-tight">
            Neighborhood Pros
            <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-sage">
              Your neighborhood. Our help.
            </span>
          </span>
        </Link>

        {/* Mobile-first: horizontal scrollable nav, large touch targets */}
        <nav aria-label="Main">
          <ul className="flex flex-wrap items-center gap-1 sm:gap-2">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="rounded px-3 py-2.5 text-[15px] font-semibold text-white/90 hover:bg-forest-light hover:text-white"
                >
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/estimate"
                className="rounded-lg bg-sage px-4 py-2.5 text-[15px] font-bold text-forest hover:bg-sage-light"
              >
                Request an Estimate
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
