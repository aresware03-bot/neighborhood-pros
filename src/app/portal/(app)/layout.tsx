import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMemberPage } from "@/lib/auth/member-guard";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/portal/dashboard", label: "Home" },
  { href: "/portal/my-jobs", label: "My Jobs" },
  { href: "/portal/schedule", label: "Schedule" },
  { href: "/portal/time", label: "Time" },
  { href: "/portal/earnings", label: "Earnings" },
  { href: "/portal/profile", label: "Profile" },
];

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMemberPage();
  return (
    <div className="min-h-screen bg-sage-light">
      <header className="sticky top-0 z-40 bg-forest text-white">
        <div className="mx-auto max-w-3xl px-4 py-3">
          <div className="flex items-center justify-between">
            <p className="font-bold">Neighborhood Pros</p>
            <p className="text-sm text-sage">Hi, {m.displayName}</p>
          </div>
          <nav aria-label="Portal" className="mt-2 overflow-x-auto">
            <ul className="flex gap-1 pb-1">
              {NAV.map((n) => (
                <li key={n.href}>
                  <Link href={n.href}
                    className="whitespace-nowrap rounded-lg px-3 py-2 text-[15px] font-semibold text-white/90 hover:bg-forest-light">
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-5">{children}</main>
    </div>
  );
}
