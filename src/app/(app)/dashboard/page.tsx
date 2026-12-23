import { pageUser, runAs } from "@/lib/auth";
import Link from "next/link";
import { AlertTriangle, Bell, Check, ChevronRight, PartyPopper, Plus, Radar, RefreshCw, ScanSearch, Send, Shirt, type LucideIcon } from "lucide-react";
import { listItems } from "@/lib/items";
import { listDeals, listWatches } from "@/lib/deals";
import { listNotifications } from "@/lib/notify";
import { listProfit } from "@/lib/profit";
import { getBoard, type Todo } from "@/lib/selling-board";
import { PLATFORM_RULES } from "@/lib/platforms";
import { ItemCard } from "@/components/ItemCard";
import { DealCard } from "@/components/DealCard";
import { EmptyState, Figures, PageHeader, SectionHead } from "@/components/ui";

export const metadata = { title: "Dashboard" };

function DashboardInner({ canList }: { canList: boolean }) {
  const items = listItems();
  const unsold = items.filter((i) => i.status !== "sold");
  const sales = listProfit().filter((r) => r.sold);
  const made = sales.reduce((s, r) => s + (r.profit ?? 0), 0);
  const unknown = sales.filter((r) => r.paid == null).length;
  const live = items.filter((i) => i.status === "listed");
  const value = unsold.reduce((s, i) => s + (i.pricing?.suggested_price ?? 0), 0);
  const deals = listDeals("new").slice(0, 3);
  const activeDeals = listDeals("active");
  const potential = activeDeals.reduce((s, d) => s + d.est_profit, 0);
  const watches = listWatches();
  const notes = listNotifications(5);
  const { todo } = getBoard();

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        title="Dashboard"
        subtitle={new Date().toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long" })}
        actions={<><Link href="/check" className="btn-ghost"><ScanSearch className="h-4 w-4" /> Fakeometer</Link><Link href="/deals" className="btn-ghost"><Radar className="h-4 w-4" /> Find deals</Link><Link href="/new" className="btn-primary hidden sm:inline-flex"><Plus className="h-4 w-4" /> Add item</Link></>}
      />

      {!items.length && (
        <section className="rounded-2xl bg-field p-5 text-white sm:p-6">
          <h2 className="text-lg font-semibold">New here? Start with one of these</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            {canList ? <Link href="/new" className="btn-ticket">Add something to sell</Link> : <Link href="/search" className="btn-ticket">Search for something to resell</Link>}
            {!canList && <Link href="/profit" className="btn bg-white/15 text-white hover:bg-white/25">Track what you buy and sell</Link>}
            <Link href="/guide" className="btn bg-white/15 text-white hover:bg-white/25">How to sell your first item</Link>
          </div>
          {!canList && <p className="mt-3 text-sm">You&apos;re on Free, which is for finding things to resell and tracking your profit. <Link href="/billing" className="font-medium underline">Pro</Link> adds pricing and listing your own items.</p>}
        </section>
      )}

      <Figures items={[
        { label: "Stock value", value: `£${Math.round(value).toLocaleString("en-GB")}`, hint: `${plural(unsold.length, "unsold item")}, at suggested prices` },
        { label: "Items for sale", value: String(live.length), hint: `${plural(items.reduce((s, i) => s + i.platform_listings.filter((l) => l.status === "live").length, 0), "listing")} across all sites` },
        { label: "Profit so far", value: `${made < 0 ? "-" : ""}£${Math.abs(Math.round(made)).toLocaleString("en-GB")}`, hint: `${plural(sales.length, "sale")}${unknown ? `, ${unknown} not counted yet` : ""}`, href: "/profit" },
        { label: "Deal profit found", value: `£${Math.round(potential).toLocaleString("en-GB")}`, hint: `${plural(activeDeals.length, "open deal")}, ${plural(watches.length, "search", "searches")}` },
      ]} />

      <div className="grid grid-cols-1 gap-x-8 gap-y-8 xl:grid-cols-3">
        <section className="min-w-0 space-y-3 xl:col-span-2">
          <SectionHead title="To do" count={todo.length} href="/selling" link="Selling" />
          {todo.length ? (
            <div className="card divide-y divide-zinc-200 overflow-hidden">{todo.slice(0, 4).map((t) => <TodoLink key={t.key} t={t} />)}</div>
          ) : (
            <p className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-surface p-4 text-sm text-zinc-700"><Check className="h-4 w-4 shrink-0 text-brand-700" /> {items.length ? "All done. Anything that sells or needs a refresh shows up here." : canList ? "Nothing to do yet. Add an item to get started." : "Nothing to do yet."}</p>
          )}
        </section>
        <section className="min-w-0 space-y-3">
          <SectionHead title="Activity" href="/notifications" link="All" />
          <div className="card divide-y divide-zinc-200 overflow-hidden">
            {notes.length ? notes.map((n) => (
              <Link key={n.id} href={n.href ?? "/notifications"} className="flex gap-3 p-4 hover:bg-zinc-50">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-zinc-300" : n.type === "delist" ? "bg-red-500" : "bg-brand-500"}`} />
                <span className="min-w-0"><span className="line-clamp-2 text-sm font-medium text-ink">{n.title}</span>{n.body && <span className="line-clamp-2 text-xs text-zinc-600">{n.body}</span>}</span>
              </Link>
            )) : <p className="flex items-center gap-3 p-4 text-sm text-zinc-600"><Bell className="h-4 w-4 shrink-0" /> Nothing yet. Sales, deals and reminders appear here.</p>}
          </div>
        </section>
      </div>

      {(canList || items.length > 0) && <section className="min-w-0 space-y-3">
        <SectionHead title="Recent items" href="/inventory" link="Inventory" />
        {items.length ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{items.slice(0, 4).map((i) => <ItemCard key={i.id} item={i} />)}</div>
        ) : (
          <EmptyState icon={Shirt} title="Add your first item" body="Upload a few photos. Vintify works out what it is, prices it and writes listings for Vinted, eBay and Depop." action={<Link href="/new" className="btn-primary"><Plus className="h-4 w-4" /> Add item</Link>} />
        )}
      </section>}

      <section className="min-w-0 space-y-3">
        <SectionHead title="Top new deals" href="/deals" link="All deals" />
        {deals.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{deals.map((d) => <DealCard key={d.id} deal={d} />)}</div>
        ) : (
          <EmptyState icon={Radar} title="No deals yet" body="Tell Vintify what you'd like to buy and resell, and it looks for ones going cheap on eBay." action={<Link href="/deals" className="btn-primary">Set up a search</Link>} />
        )}
      </section>
    </div>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const TODO: Record<Todo["kind"], { icon: LucideIcon; c: string }> = {
  delist: { icon: AlertTriangle, c: "bg-red-50 text-red-700" },
  sold: { icon: PartyPopper, c: "bg-violet-50 text-violet-700" },
  repost: { icon: RefreshCw, c: "bg-amber-50 text-amber-700" },
  post: { icon: Send, c: "bg-sky-50 text-sky-700" },
};

/** One job. It opens the item, or the Selling page when there's a question to answer. */
function TodoLink({ t }: { t: Todo }) {
  const { icon: Icon, c } = TODO[t.kind];
  const site = t.kind === "post" ? "" : PLATFORM_RULES[t.platform].name;
  const text = t.kind === "delist" ? `Take it down from ${site}` : t.kind === "sold" ? `Did it sell on ${site}?` : t.kind === "repost" ? `Freshen it up on ${site}` : "Ready to post";
  const href = t.kind === "sold" || !t.itemId ? "/selling" : `/items/${t.itemId}`;
  return (
    <Link href={href} className="flex items-center gap-3 p-4 hover:bg-zinc-50">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${c}`}><Icon className="h-4.5 w-4.5" /></span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">{text}</span><span className="block truncate text-sm text-zinc-600">{t.name}</span></span>
      <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
    </Link>
  );
}

export default async function Dashboard() {
  const { user, plan } = await pageUser();
  return runAs(user, () => DashboardInner({ canList: plan.items > 0 }));
}
