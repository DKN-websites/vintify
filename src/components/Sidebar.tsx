"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Bell, Bookmark, CircleHelp, CreditCard, LayoutDashboard, Menu, Plus, PoundSterling, Puzzle, Radar, ScanSearch, Search, Settings, Shield, Shirt, Store, X } from "lucide-react";
import type { UsageRow } from "@/lib/allowance";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { SearchBar } from "./SearchBar";

/** Each section has its own icon colour so the nav is easy to scan. */
const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, color: "text-emerald-500" },
  { href: "/inventory", label: "Inventory", icon: Shirt, color: "text-sky-500" },
  { href: "/selling", label: "Selling", icon: Store, color: "text-orange-500" },
  { href: "/profit", label: "Profit", icon: PoundSterling, color: "text-green-500" },
  { href: "/deals", label: "Deal finder", icon: Radar, color: "text-amber-500" },
  { href: "/check", label: "Fakeometer", icon: ScanSearch, color: "text-fuchsia-500" },
  { href: "/extension", label: "Chrome extension", icon: Puzzle, color: "text-lime-500" },
  { href: "/saved", label: "Saved", icon: Bookmark, color: "text-violet-500" },
  { href: "/notifications", label: "Notifications", icon: Bell, color: "text-rose-500" },
  { href: "/guide", label: "How to sell", icon: CircleHelp, color: "text-cyan-500" },
  { href: "/settings", label: "Settings", icon: Settings, color: "text-slate-400" },
  { href: "/billing", label: "Plan and billing", icon: CreditCard, color: "text-teal-500" },
];
const ADMIN = { href: "/admin", label: "Admin", icon: Shield, color: "text-indigo-500" };

export interface SidebarAccount { email: string; plan: string; planId: string; usage: UsageRow[]; admin: boolean }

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
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  const active = (href: string) => path === href || path.startsWith(href + "/") || (href === "/inventory" && path.startsWith("/items"));

  return (
    <>
      {/* Desktop */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col overflow-y-auto border-r border-zinc-200 bg-surface lg:flex">
        <Link href="/" className="px-5 pt-5 pb-6"><Logo /></Link>
        <div className="px-3">
          <Link href="/new" className="btn-primary w-full"><Plus className="h-4 w-4" /> Add item</Link>
          <Suspense><SearchBar className="mt-3" /></Suspense>
        </div>
        <nav className="mt-6 flex-1 space-y-0.5 px-3">
          {[...NAV, ...(account.admin ? [ADMIN] : [])].map(({ href, label, icon: Icon, color }) => (
            <Link key={href} href={href} className={`relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${active(href) ? "bg-brand-50 text-brand-800 before:absolute before:inset-y-2 before:-left-3 before:w-1 before:rounded-r-full before:bg-brand-500" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"}`}>
              <Icon className={`h-4.5 w-4.5 ${color}`} />
              {label}
              {href === "/notifications" && unread > 0 && <span className="ml-auto rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold text-white">{unread > 99 ? "99+" : unread}</span>}
            </Link>
          ))}
        </nav>
        <div className="px-3 pb-1"><ThemeToggle label className="w-full" /></div>
        <UsageCard account={account} ai={ai} ebay={ebay} className="m-3" />
      </aside>

      {/* Mobile: slim top bar, bottom tab bar, and a "More" sheet for everything else */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link href="/dashboard"><Logo /></Link>
          <div className="flex items-center gap-2">
            <Link href="/search" className="grid h-10 w-10 place-items-center rounded-xl border border-zinc-200 bg-surface" aria-label="Search"><Search className="h-4.5 w-4.5 text-sky-500" /></Link>
            <ThemeToggle />
            <Link href="/notifications" className="relative grid h-10 w-10 place-items-center rounded-xl border border-zinc-200 bg-surface" aria-label="Notifications">
              <Bell className="h-4.5 w-4.5 text-rose-500" />
              {unread > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-rose-500 px-1.5 text-[10px] font-semibold text-white">{unread > 99 ? "99+" : unread}</span>}
            </Link>
          </div>
        </div>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Main">
        <div className="grid grid-cols-5 items-end">
          {[NAV[0], NAV[1]].map((n) => <Tab key={n.href} {...n} on={active(n.href)} />)}
          <Link href="/new" className="flex flex-col items-center gap-0.5 pb-2" aria-label="Add item">
            <span className="-mt-5 grid h-13 w-13 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-teal-600 text-white shadow-lift ring-4 ring-zinc-50"><Plus className="h-6 w-6" /></span>
            <span className="text-[11px] font-medium text-zinc-600">Add</span>
          </Link>
          <Tab {...NAV[2]} on={active(NAV[2].href)} />
          <button type="button" onClick={() => setMore(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-zinc-600">
            <Menu className="h-5.5 w-5.5 text-zinc-500" />More
          </button>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close" onClick={() => setMore(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-lift">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-base font-semibold text-ink">Menu</span>
              <button type="button" onClick={() => setMore(false)} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-zinc-100" aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[...NAV.slice(3), ...(account.admin ? [ADMIN] : [])].map(({ href, label, icon: Icon, color }) => (
                <Link key={href} href={href} className={`flex items-center gap-3 rounded-2xl border border-zinc-200 p-3 text-sm font-medium ${active(href) ? "bg-brand-50 text-brand-800" : "text-zinc-700"}`}>
                  <Icon className={`h-5 w-5 ${color}`} />{label}
                </Link>
              ))}
            </div>
            <UsageCard account={account} ai={ai} ebay={ebay} className="mt-3" />
          </div>
        </div>
      )}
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

function UsageCard({ account, ai, ebay, className = "" }: { account: SidebarAccount; ai: boolean; ebay: boolean; className?: string }) {
  return (
    <div className={`rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-xs ${className}`}>
      <div className="flex items-center justify-between">
        <span className="font-semibold text-zinc-800">{account.plan} plan</span>
        {(account.planId === "free" || account.planId === "base") && <Link href="/billing" className="font-semibold text-brand-700 hover:underline">Upgrade</Link>}
      </div>
      {account.usage.map((u) => (
        <div key={u.label}>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200">
            <div className={`h-full rounded-full ${u.used >= u.limit ? "bg-amber-500" : "bg-brand-600"}`} style={{ width: `${Math.min(100, (u.used / u.limit) * 100)}%` }} />
          </div>
          <div className="mt-1.5 text-zinc-600">{u.used} of {u.limit} {u.label} this {u.per}</div>
        </div>
      ))}
      <div className="mt-3 truncate border-t border-zinc-200 pt-2 text-zinc-500" title={account.email}>{account.email}</div>
      {account.admin && (
        <div className="mt-2 space-y-1.5">
          <Status on={ai} label="Claude AI" />
          <Status on={ebay} label="eBay API" />
        </div>
      )}
    </div>
  );
}

function Tab({ href, label, icon: Icon, color, on }: { href: string; label: string; icon: typeof Bell; color: string; on: boolean }) {
  return (
    <Link href={href} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${on ? "text-brand-700" : "text-zinc-600"}`}>
      <Icon className={`h-5.5 w-5.5 ${on ? "text-brand-600" : color}`} />{label}
    </Link>
  );
}
