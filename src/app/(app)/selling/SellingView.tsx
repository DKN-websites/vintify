"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AlertTriangle, CalendarClock, Coins, Eye, ExternalLink, Heart, PackageCheck, PartyPopper, Plus, PoundSterling, RefreshCw, Send, Shirt, Store, Tag } from "lucide-react";
import { AlertsButton } from "@/components/AlertsButton";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import { PLATFORM_RULES } from "@/lib/platforms";
import type { Board, BoardListing, BoardRow, Todo } from "@/lib/selling-board";
import { PLATFORMS, type Platform } from "@/lib/types";

const DOT: Record<Platform, string> = { vinted: "bg-teal-500", ebay: "bg-blue-500", depop: "bg-red-500" };
const HEALTH = { new: "bg-zinc-100 text-zinc-600", check: "bg-sky-50 text-sky-700", ok: "bg-brand-50 text-brand-700", slow: "bg-amber-50 text-amber-800", repost: "bg-red-50 text-red-700" };
const TODO = {
  delist: { icon: AlertTriangle, c: "bg-red-50 text-red-700" },
  sold: { icon: PartyPopper, c: "bg-violet-50 text-violet-700" },
  repost: { icon: RefreshCw, c: "bg-amber-50 text-amber-700" },
  post: { icon: Send, c: "bg-sky-50 text-sky-700" },
};
const name = (p: Platform) => PLATFORM_RULES[p].name;
const pounds = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const daysUp = (s: string) => { const d = Math.floor((Date.now() - new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z").getTime()) / 86400_000); return d <= 0 ? "Listed today" : `${d} day${d === 1 ? "" : "s"} up`; };
const TODO_SHORT = 5;

type Act = (key: string, url: string, body: object) => void;

export default function SellingView({ board: b }: { board: Board }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Platform | "all">("all");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [allTodo, setAllTodo] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const rows = filter === "all" ? b.rows : b.rows.filter((r) => r.listings.some((l) => l.platform === filter));
  const total = PLATFORMS.reduce((s, p) => s + b.live[p], 0);
  const todo = allTodo ? b.todo : b.todo.slice(0, TODO_SHORT);
  const working = !!busy || refreshing;

  const act: Act = async (key, url, body) => {
    setBusy(key); setErr("");
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "That didn't work. Please try again.");
      startRefresh(() => router.refresh());
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(""); }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader title="Selling" subtitle="Everything you have up on Vinted, eBay and Depop." actions={<Link href="/new" className="btn-primary hidden sm:inline-flex"><Plus className="h-4 w-4" /> Add item</Link>} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Listings up" value={String(total)} hint={PLATFORMS.map((p) => `${b.live[p]} ${name(p)}`).join(" · ")} icon={Tag} tone="sky" />
        <StatCard label="Asking price" value={pounds(Math.round(b.asking))} hint={`${b.rows.length} item${b.rows.length === 1 ? "" : "s"} for sale`} icon={Coins} tone="brand" />
        <StatCard label="Sold this month" value={pounds(Math.round(b.soldMonth.total))} hint={`${b.soldMonth.count} item${b.soldMonth.count === 1 ? "" : "s"}`} icon={PackageCheck} tone="violet" />
        <StatCard label="To do" value={String(b.todo.length)} hint={b.todo.length ? "See the list below" : "All done"} icon={CalendarClock} tone="amber" />
      </div>

      <AlertsButton />
      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      {b.todo.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">To do</h2>
          <div className="card divide-y divide-zinc-100">
            {todo.map((t) => <TodoRow key={t.key} t={t} act={act} busy={working} />)}
          </div>
          {b.todo.length > TODO_SHORT && <button className="btn-ghost btn-sm" onClick={() => setAllTodo(!allTodo)}>{allTodo ? "Show less" : `Show all ${b.todo.length}`}</button>}
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">For sale now</h2>
          <div className="flex w-full gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-surface p-1 shadow-soft sm:w-fit">
            {(["all", ...PLATFORMS] as const).map((f) => (
              <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap ${filter === f ? "bg-brand-600 text-white shadow-soft" : "text-zinc-600 hover:bg-zinc-100"}`}>
                {f === "all" ? "All" : name(f)} <span className={filter === f ? "text-white/75" : "text-zinc-400"}>{f === "all" ? b.rows.length : b.live[f]}</span>
              </button>
            ))}
          </div>
        </div>
        {rows.length ? (
          <div className="card divide-y divide-zinc-100">{rows.map((r) => <Row key={r.key} r={r} act={act} busy={working} />)}</div>
        ) : (
          <EmptyState icon={Shirt} title={filter === "all" ? "Nothing up for sale yet" : `Nothing on ${name(filter)} yet`} body="Post an item and mark it listed, or add your Vinted or Depop page below." action={<Link href="/inventory?status=ready" className="btn-primary">See items ready to post</Link>} />
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-semibold text-ink"><CalendarClock className="h-5 w-5 text-brand-600" /> Best time to post next</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {b.best.map((t) => (
              <li key={t.platform} className="flex items-center justify-between gap-3">
                <Site p={t.platform} />
                {t.now ? <b className="text-brand-700">Now is good</b> : <span className="text-zinc-700">{t.next}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">UK time. These are general selling tips, not figures from the sites.</p>
        </section>
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-semibold text-ink"><Store className="h-5 w-5 text-brand-600" /> Where this comes from</h2>
          <ul className="mt-3 space-y-3 text-sm text-zinc-700">
            <li><Site p="ebay" /><p className="mt-0.5 text-zinc-500">{b.ebay === "on" ? "Connected. Vintify checks for sales about every 15 minutes." : b.ebay === "off" ? <>Not connected. <Link className="font-medium text-brand-700 underline" href="/settings">Connect eBay</Link> and Vintify spots sales by itself.</> : "eBay selling isn't switched on yet, so mark eBay sales yourself."}</p></li>
            {(["vinted", "depop"] as const).map((p) => (
              <li key={p}><Site p={p} /><p className="mt-0.5 text-zinc-500">{b.pages[p] ? `Your page was last read ${new Date(b.pages[p]!).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.` : <>On a computer, open your own {name(p)} page, click the green Vintify button and choose <b>Add my page to Selling</b>. <Link className="font-medium text-brand-700 underline" href="/extension">Get the extension</Link></>}</p></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

const Site = ({ p }: { p: Platform }) => <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800"><span className={`h-2 w-2 rounded-full ${DOT[p]}`} />{name(p)}</span>;

function Thumb({ src }: { src: string | null }) {
  return (
    <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-zinc-100 text-zinc-400">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-full w-full object-cover" /> : <Shirt className="h-5 w-5" />}
    </span>
  );
}
const Open = ({ url, p }: { url: string; p: Platform }) => <a className="btn-ghost btn-sm" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5" /> Open on {name(p)}</a>;

function TodoRow({ t, act, busy }: { t: Todo; act: Act; busy: boolean }) {
  const { icon: Icon, c } = TODO[t.kind];
  const [selling, setSelling] = useState(false);
  const text = t.kind === "delist" ? { h: `Take it down from ${name(t.platform)}`, d: `It sold${t.soldOn ? ` on ${name(t.soldOn)}` : ""}. Remove this one so you don't sell it twice.` }
    : t.kind === "sold" ? { h: t.gone ? `Did it sell on ${name(t.platform)}?` : `Looks sold on ${name(t.platform)}`, d: t.gone ? `It's no longer on your ${name(t.platform)} page.` : `${name(t.platform)} shows it as sold.` }
    : t.kind === "repost" ? { h: `Repost it on ${name(t.platform)}`, d: t.detail }
    : { h: "Ready to post", d: "The listing is written but it isn't up anywhere yet." };
  return (
    <div className="p-4">
      <div className="flex gap-3">
        <Thumb src={t.image} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm text-zinc-500">{t.name}</div>
          <div className="flex items-center gap-2 text-sm font-semibold text-ink"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ${c}`}><Icon className="h-3.5 w-3.5" /></span>{text.h}</div>
          <p className="mt-0.5 text-sm text-zinc-600">{text.d}</p>
          {!selling && (
            <div className="mt-2 flex flex-wrap gap-2">
              {t.kind === "delist" && <>{t.url && <Open url={t.url} p={t.platform} />}<button className="btn-primary btn-sm" disabled={busy} onClick={() => act(t.key, `/api/items/${t.itemId}/platforms`, { platform: t.platform, action: "delisted" })}>I&apos;ve removed it</button></>}
              {t.kind === "sold" && <><button className="btn-primary btn-sm" disabled={busy} onClick={() => setSelling(true)}>Yes, it sold</button><button className="btn-ghost btn-sm" disabled={busy} onClick={() => act(t.key, `/api/page-listings/${t.pageId}`, { action: "removed" })}>No, I took it down</button></>}
              {t.kind === "repost" && <>{t.itemId ? <Link className="btn-primary btn-sm" href={`/items/${t.itemId}`}>How to repost</Link> : <button className="btn-ghost btn-sm" disabled={busy} onClick={() => act(t.key, `/api/page-listings/${t.pageId}`, { action: "removed" })}>I&apos;ve taken it down</button>}{t.url && <Open url={t.url} p={t.platform} />}</>}
              {t.kind === "post" && <Link className="btn-primary btn-sm" href={`/items/${t.itemId}`}>Post it</Link>}
            </div>
          )}
          {selling && t.kind === "sold" && <SoldForm sites={[{ platform: t.platform, price: t.price }]} busy={busy} onCancel={() => setSelling(false)} onSave={(_p, price) => act(t.key, `/api/page-listings/${t.pageId}`, { action: "sold", price })} />}
        </div>
      </div>
    </div>
  );
}

function Row({ r, act, busy }: { r: BoardRow; act: Act; busy: boolean }) {
  const [selling, setSelling] = useState(false);
  const title = <span className="line-clamp-2 text-sm font-semibold text-ink">{r.name}</span>;
  return (
    <div className="p-4">
      <div className="flex items-start gap-3">
        <Thumb src={r.image} />
        <div className="min-w-0 flex-1">
          {r.itemId ? <Link href={`/items/${r.itemId}`} className="hover:underline">{title}</Link> : title}
          <ul className="mt-1.5 space-y-1.5">{r.listings.map((l) => <ListingLine key={l.platform} l={l} />)}</ul>
        </div>
        {!selling && <button className="btn-ghost btn-sm shrink-0" disabled={busy} onClick={() => setSelling(true)}><PoundSterling className="h-3.5 w-3.5" /> Sold</button>}
      </div>
      {selling && <SoldForm sites={r.listings} busy={busy} onCancel={() => setSelling(false)} onSave={(platform, price) => r.itemId
        ? act(r.key, `/api/items/${r.itemId}/platforms`, { platform, action: "sold", price })
        : act(r.key, `/api/page-listings/${r.pageId}`, { action: "sold", price })} />}
    </div>
  );
}

function ListingLine({ l }: { l: BoardListing }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
      {l.url ? <a href={l.url} target="_blank" rel="noopener noreferrer" className="hover:underline"><Site p={l.platform} /></a> : <Site p={l.platform} />}
      {l.price != null && <span className="font-semibold text-zinc-800">{pounds(l.price)}</span>}
      {l.listedAt && <span suppressHydrationWarning>{daysUp(l.listedAt)}</span>}
      {l.views != null && <span className="inline-flex items-center gap-1" title="Views"><Eye className="h-3.5 w-3.5" />{l.views}</span>}
      {l.likes != null && <span className="inline-flex items-center gap-1" title="Likes"><Heart className="h-3.5 w-3.5" />{l.likes}</span>}
      {l.health && l.health.level !== "new" && <span title={l.health.detail} className={`badge ${HEALTH[l.health.level]}`}>{l.health.level === "check" ? "Add its views" : l.health.title}</span>}
    </li>
  );
}

/** Where it sold and for how much. Asked every time, because marking it sold also flags the other sites. */
function SoldForm({ sites, busy, onSave, onCancel }: { sites: { platform: Platform; price: number | null }[]; busy: boolean; onSave: (p: Platform, price: number | null) => void; onCancel: () => void }) {
  const [platform, setPlatform] = useState(sites[0].platform);
  const [price, setPrice] = useState(sites[0].price ? String(sites[0].price) : "");
  const value = price.trim() === "" ? null : Number(price.replace(",", "."));
  const bad = value != null && !(value >= 0 && value < 100_000);
  return (
    <form className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-zinc-50 p-3" onSubmit={(e) => { e.preventDefault(); if (!bad) onSave(platform, value); }}>
      {sites.length > 1 && (
        <label className="block"><span className="label">Sold on</span>
          <select className="input" value={platform} onChange={(e) => { const s = sites.find((x) => x.platform === e.target.value)!; setPlatform(s.platform); setPrice(s.price ? String(s.price) : ""); }}>
            {sites.map((s) => <option key={s.platform} value={s.platform}>{name(s.platform)}</option>)}
          </select>
        </label>
      )}
      <label className="block"><span className="label">Sold for £</span><input className="input w-24" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={bad} /></label>
      <button className="btn-primary" disabled={busy || bad}>Mark sold</button>
      <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
    </form>
  );
}
