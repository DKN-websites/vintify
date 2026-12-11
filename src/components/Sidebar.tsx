"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, Bookmark, CreditCard, LayoutDashboard, Plus, Radar, Settings, Shield, Shirt } from "lucide-react";
import { Logo } from "./Logo";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inventory", label: "Inventory", icon: Shirt },
  { href: "/deals", label: "Deal finder", icon: Radar },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/billing", label: "Plan and billing", icon: CreditCard },
];

export interface SidebarAccount { email: string; plan: string; planId: string; used: number; limit: number; admin: boolean }

function useUnread() {
  const [n, setN] = useState(0);
  const path = usePathname();
  useEffect(() => {
    let live = true;
    const load = () => fetch("/api/notifications").then((r) => r.json()).then((j) => live && setN(j.unread)).catch(() => {});
    load();
    const t = setInterval(load, 30_000);
    return () => { live = false; clearInterval(t); };
  }, [path]);
  return n;
}

export function Sidebar({ ai, ebay, account }: { ai: boolean; ebay: boolean; account: SidebarAccount }) {
  const path = usePathname();
  const unread = useUnread();
  const active = (href: string) => path === href || path.startsWith(href + "/") || (href === "/inventory" && path.startsWith("/items"));

  return (
    <>
      {/* Desktop */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-zinc-200 bg-white lg:flex">
        <Link href="/" className="px-5 pt-5 pb-6"><Logo /></Link>
        <div className="px-3">
          <Link href="/new" className="btn-primary w-full"><Plus className="h-4 w-4" /> Add item</Link>
        </div>
        <nav className="mt-6 flex-1 space-y-0.5 px-3">
          {[...NAV, ...(account.admin ? [{ href: "/admin", label: "Admin", icon: Shield }] : [])].map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${active(href) ? "bg-brand-50 text-brand-800" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"}`}>
              <Icon className={`h-4.5 w-4.5 ${active(href) ? "text-brand-600" : "text-zinc-400"}`} />
              {label}
              {href === "/notifications" && unread > 0 && <span className="ml-auto rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold text-white">{unread > 99 ? "99+" : unread}</span>}
            </Link>
          ))}
        </nav>
        <div className="m-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-zinc-800">{account.plan} plan</span>
            {account.planId === "base" && <Link href="/billing" className="font-semibold text-brand-700 hover:underline">Upgrade</Link>}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200">
            <div className={`h-full rounded-full ${account.used >= account.limit ? "bg-amber-500" : "bg-brand-500"}`} style={{ width: `${Math.min(100, (account.used / account.limit) * 100)}%` }} />
          </div>
          <div className="mt-1.5 text-zinc-500">{account.used} of {account.limit} items this month</div>
          <div className="mt-3 truncate border-t border-zinc-200 pt-2 text-zinc-500" title={account.email}>{account.email}</div>
          {account.admin && (
            <div className="mt-2 space-y-1.5">
              <Status on={ai} label="Claude AI" />
              <Status on={ebay} label="eBay API" />
            </div>
          )}
        </div>
      </aside>

      {/* Mobile */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/90 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Link href="/"><Logo /></Link>
          <div className="flex items-center gap-2">
            <Link href="/notifications" className="relative grid h-10 w-10 place-items-center rounded-xl border border-zinc-200" aria-label="Notifications">
              <Bell className="h-4.5 w-4.5" />
              {unread > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold text-white">{unread}</span>}
            </Link>
            <Link href="/new" className="btn-primary"><Plus className="h-4 w-4" /> Add</Link>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
          {NAV.slice(0, 4).map(({ href, label }) => (
            <Link key={href} href={href} className={`rounded-lg px-3 py-1.5 text-sm whitespace-nowrap ${active(href) ? "bg-brand-50 font-medium text-brand-800" : "text-zinc-600"}`}>{label}</Link>
          ))}
        </nav>
      </header>
    </>
  );
}

function Status({ on, label }: { on: boolean; label: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-zinc-600">{label}</span>
      <span className={`flex items-center gap-1.5 font-medium ${on ? "text-brand-700" : "text-amber-700"}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-brand-500" : "bg-amber-500"}`} />
        {on ? "Live" : "Demo"}
      </span>
    </div>
  );
}
