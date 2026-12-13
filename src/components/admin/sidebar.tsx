"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard, Users, FileText, Briefcase, HardHat, Clock,
  DollarSign, Package, IdCard, MessageSquare, Megaphone, Settings,
  BarChart3, LogOut, Menu, X,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  permission?: string;
}

const ICONS = {
  LayoutDashboard, Users, FileText, Briefcase, HardHat, Clock,
  DollarSign, Package, IdCard, MessageSquare, Megaphone, Settings, BarChart3,
};

export default function AdminSidebar({
  items, userName, roleName,
}: {
  items: NavItem[];
  userName: string;
  roleName: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav aria-label="Admin" className="flex h-full flex-col">
      <div className="border-b border-white/10 px-4 py-4">
        <p className="text-sm font-bold text-white">Neighborhood Pros</p>
        <p className="text-xs text-sage">Founder portal</p>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-semibold ${
                  active ? "bg-sage text-forest" : "text-white/85 hover:bg-forest-light"
                }`}
              >
                <Icon size={18} aria-hidden />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-white/10 p-3">
        <p className="truncate px-2 text-sm font-bold text-white">{userName}</p>
        <p className="px-2 text-xs text-sage">{roleName}</p>
        <form action="/admin/logout" method="get">
          <button
            type="submit"
            className="mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-[15px] font-semibold text-white/80 hover:bg-forest-light"
          >
            <LogOut size={18} aria-hidden /> Sign out
          </button>
        </form>
      </div>
    </nav>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between bg-forest px-4 py-3 lg:hidden">
        <p className="font-bold text-white">Founder portal</p>
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          className="rounded-lg p-2 text-white hover:bg-forest-light"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 bg-forest lg:hidden">{nav}</div>
      )}
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 bg-forest lg:block">
        {nav}
      </aside>
    </>
  );
}
