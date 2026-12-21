import { pageUser, runAs } from "@/lib/auth";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Bell, Coins, PackageCheck, Plus, Radar, ScanSearch, Shirt, Store, Tag } from "lucide-react";
import { listItems } from "@/lib/items";
import { listDeals, listWatches } from "@/lib/deals";
import { listNotifications } from "@/lib/notify";
import { PLATFORM_RULES } from "@/lib/platforms";
import { ItemCard } from "@/components/ItemCard";
import { DealCard } from "@/components/DealCard";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "Dashboard" };

function DashboardInner() {
  const items = listItems();
  const unsold = items.filter((i) => i.status !== "sold");
  const sold = items.filter((i) => i.status === "sold");
  const live = items.filter((i) => i.status === "listed");
  const value = unsold.reduce((s, i) => s + (i.pricing?.suggested_price ?? 0), 0);
  const revenue = sold.reduce((s, i) => s + (i.sold_price ?? i.pricing?.suggested_price ?? 0), 0);
  const deals = listDeals("new").slice(0, 3);
  const activeDeals = listDeals("active");
  const potential = activeDeals.reduce((s, d) => s + d.est_profit, 0);
  const watches = listWatches();
  const toDelist = items.flatMap((i) => i.platform_listings.filter((l) => l.status === "needs_delist").map((l) => ({ i, l })));
  const notes = listNotifications(5);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        subtitle={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
        actions={<><Link href="/selling" className="btn-ghost"><Store className="h-4 w-4 text-orange-500" /> Selling</Link><Link href="/check" className="btn-ghost"><ScanSearch className="h-4 w-4 text-fuchsia-500" /> Fakeometer</Link><Link href="/deals" className="btn-ghost"><Radar className="h-4 w-4" /> Find deals</Link><Link href="/new" className="btn-primary"><Plus className="h-4 w-4" /> Add item</Link></>}
      />

      {toDelist.length > 0 && (
        <div className="flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <div className="font-semibold">Remove {toDelist.length} listing{toDelist.length > 1 ? "s" : ""} now to avoid selling twice</div>
            <ul className="mt-1 space-y-0.5">
              {toDelist.map(({ i, l }) => (
                <li key={i.id + l.platform}><Link className="underline underline-offset-2" href={`/items/${i.id}`}>{i.attributes?.brand} {i.attributes?.item_type}</Link> sold on {i.sold_platform && PLATFORM_RULES[i.sold_platform].name}, still live on <b>{PLATFORM_RULES[l.platform].name}</b></li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Stock value" value={`£${value.toLocaleString()}`} hint={`${unsold.length} items at suggested prices`} icon={Coins} tone="brand" />
        <StatCard label="Live listings" value={String(live.length)} hint={`${items.reduce((s, i) => s + i.platform_listings.filter((l) => l.status === "live").length, 0)} across all platforms`} icon={Tag} tone="sky" />
        <StatCard label="Sold" value={`£${Math.round(revenue).toLocaleString()}`} hint={`${sold.length} items`} icon={PackageCheck} tone="violet" />
        <StatCard label="Deal profit found" value={`£${Math.round(potential).toLocaleString()}`} hint={`${activeDeals.length} open deals · ${watches.length} searches`} icon={Radar} tone="amber" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="min-w-0 space-y-4 xl:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Top new deals</h2>
            <Link href="/deals" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">All deals <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {deals.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{deals.map((d) => <DealCard key={d.id} deal={d} />)}</div>
          ) : (
            <EmptyState icon={Radar} title="No deals yet" body="Tell Vintify what you like to flip and it watches eBay for underpriced, misspelt and badly listed items." action={<Link href="/deals" className="btn-primary">Set up a search</Link>} />
          )}
        </section>
        <section className="min-w-0 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Activity</h2>
            <Link href="/notifications" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">All <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="card divide-y divide-zinc-100">
            {notes.length ? notes.map((n) => (
              <Link key={n.id} href={n.href ?? "/notifications"} className="flex gap-3 p-4 hover:bg-zinc-50">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-zinc-300" : n.type === "delist" ? "bg-red-500" : "bg-brand-500"}`} />
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{n.title}</span>{n.body && <span className="line-clamp-2 text-xs text-zinc-500">{n.body}</span>}</span>
              </Link>
            )) : <div className="flex items-center gap-3 p-5 text-sm text-zinc-500"><Bell className="h-4 w-4" /> Nothing yet. Alerts for deals, sales and stale listings appear here.</div>}
          </div>
        </section>
      </div>

      <section className="min-w-0 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent items</h2>
          <Link href="/inventory" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">Inventory <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {items.length ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{items.slice(0, 4).map((i) => <ItemCard key={i.id} item={i} />)}</div>
        ) : (
          <EmptyState icon={Shirt} title="Add your first item" body="Upload a few photos. Vintify identifies it, prices it and writes listings for Vinted, eBay and Depop." action={<Link href="/new" className="btn-primary"><Plus className="h-4 w-4" /> Add item</Link>} />
        )}
      </section>
    </div>
  );
}

export default async function Dashboard() {
  const { user } = await pageUser();
  return runAs(user, () => DashboardInner());
}
