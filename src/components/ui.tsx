import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { Platform } from "@/lib/types";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-ink sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Something the user should know before they start, such as a feature being unavailable. */
export const Notice = ({ children }: { children: React.ReactNode }) => <p role="status" className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{children}</p>;

/** Each site's paper colour, for tags and rows that belong to that site only. */
export const PAPER: Record<Platform, string> = { vinted: "bg-vinted", ebay: "bg-ebay", depop: "bg-depop" };

/** Key numbers in one panel, split by hairlines. Two across on phones, all in a row on wide screens. */
export function Figures({ items }: { items: { label: string; value: string; hint?: string; href?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-200 lg:grid-cols-4">
      {items.map((f) => (
        <div key={f.label} className="min-w-0 bg-surface px-4 py-3.5 sm:px-5 sm:py-4">
          <dt className="text-xs text-zinc-600 sm:text-sm">{f.href ? <Link href={f.href} className="underline underline-offset-2 hover:text-ink">{f.label}</Link> : f.label}</dt>
          <dd className="mt-0.5"><span className="block truncate text-xl font-semibold text-ink tabular-nums sm:text-2xl">{f.value}</span>{f.hint && <span className="block text-xs leading-snug text-zinc-600">{f.hint}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A section heading with an optional "see all" link. */
export function SectionHead({ title, count, href, link }: { title: string; count?: number; href?: string; link?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold text-ink">{title}{count != null && count > 0 && <span className="ml-1.5 font-normal text-zinc-500 tabular-nums">{count}</span>}</h2>
      {href && <Link href={href} className="flex min-h-9 items-center gap-1 text-sm font-medium text-brand-700 hover:underline">{link}<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>}
    </div>
  );
}

/** The bar of choices above a list, and one choice in it. */
export const SEGMENTS = "flex w-full gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-surface p-1 sm:w-fit";
export const segment = (on: boolean) => `flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-brand-600 sm:min-h-8 ${on ? "bg-field text-white" : "text-zinc-700 hover:bg-zinc-100"}`;

export function EmptyState({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Icon className="h-6 w-6" /></span>
      <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-zinc-600">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** What an item's state is called wherever it's shown. */
export const STATUS_LABEL = { draft: "Not finished", ready: "Ready to post", listed: "For sale", sold: "Sold" };

export const STATUS_BADGE: Record<string, string> = {
  draft: "bg-zinc-100 text-zinc-700",
  ready: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
  listed: "bg-brand-50 text-brand-700 ring-1 ring-brand-200",
  live: "bg-brand-50 text-brand-700 ring-1 ring-brand-200",
  sold: "bg-violet-50 text-violet-700 ring-1 ring-violet-200",
  needs_delist: "bg-red-50 text-red-700 ring-1 ring-red-200",
  delisted: "bg-zinc-100 text-zinc-500",
};
