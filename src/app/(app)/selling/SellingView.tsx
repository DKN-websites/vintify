"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { AlertTriangle, Check, Eye, ExternalLink, Heart, PartyPopper, Plus, RefreshCw, Send, Shirt, TrendingDown, TrendingUp } from "lucide-react";
import { AlertsButton } from "@/components/AlertsButton";
import { EmptyState, PageHeader } from "@/components/ui";
import { PLATFORM_RULES } from "@/lib/platforms";
import type { Board, BoardListing, BoardRow, Todo } from "@/lib/selling-board";
import type { Trend } from "@/lib/listing-stats";
import { PLATFORMS, type Platform } from "@/lib/types";

/** Each site's ticket colour, the same as on the home page. */
const PAPER: Record<Platform, string> = { vinted: "bg-vinted", ebay: "bg-ebay", depop: "bg-depop" };
const HEALTH = { new: "text-zinc-600", check: "text-sky-700", ok: "text-brand-700", slow: "text-amber-800", repost: "text-red-700" };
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

const SORTS = { newest: "Newest first", up: "Getting more views", down: "Getting fewer views" } as const;
type Sort = keyof typeof SORTS;
const is = (r: BoardRow, d: "up" | "down") => r.listings.some((l) => l.trend?.direction === d);
const gained = (r: BoardRow) => r.listings.reduce((s, l) => s + (l.trend?.views ?? l.trend?.likes ?? 0), 0);

type Act = (key: string, url: string, body: object) => void;

export default function SellingView({ board: b }: { board: Board }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Platform | "all">("all");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [allTodo, setAllTodo] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [sort, setSort] = useState<Sort>("newest");
  const onSite = filter === "all" ? b.rows : b.rows.filter((r) => r.listings.some((l) => l.platform === filter));
  const rows = sort === "newest" ? onSite : [...onSite].sort((x, y) => Number(is(y, sort)) - Number(is(x, sort)) || (sort === "up" ? gained(y) - gained(x) : gained(x) - gained(y)));
  const tracked = b.rows.some((r) => r.listings.some((l) => l.trend));
  const up = b.rows.filter((r) => is(r, "up")).length, down = b.rows.filter((r) => is(r, "down")).length;
  // New readings arrive while the page is open, so fetch them every few minutes.
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) router.refresh(); }, 3 * 60_000);
    return () => clearInterval(t);
  }, [router]);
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

      <dl className="grid grid-cols-3 divide-x divide-zinc-200 rounded-2xl border border-zinc-200 bg-surface">
        <Figure label="Sold this month" value={pounds(Math.round(b.soldMonth.total))} hint={`${b.soldMonth.count} item${b.soldMonth.count === 1 ? "" : "s"}`} />
        <Figure label="For sale" value={pounds(Math.round(b.asking))} hint={`${b.rows.length} item${b.rows.length === 1 ? "" : "s"}`} />
        <Figure label="Listings up" value={String(total)} hint={PLATFORMS.map((p) => `${b.live[p]} ${name(p)}`).join(", ")} />
      </dl>
      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      <div className="grid gap-x-8 gap-y-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <section className="min-w-0 space-y-3">
          <h2 className="text-lg font-semibold text-ink">To do {b.todo.length > 0 && <span className="font-normal text-zinc-500 tabular-nums">{b.todo.length}</span>}</h2>
          {b.todo.length > 0 ? (
            <div className="card divide-y divide-zinc-200">
              {todo.map((t) => <TodoRow key={t.key} t={t} act={act} busy={working} />)}
            </div>
          ) : (
            <p className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-surface p-4 text-sm text-zinc-700"><Check className="h-4 w-4 shrink-0 text-brand-700" /> All done. Anything that sells or needs a refresh shows up here.</p>
          )}
          {b.todo.length > TODO_SHORT && <button className="btn-ghost" onClick={() => setAllTodo(!allTodo)}>{allTodo ? "Show less" : `Show all ${b.todo.length}`}</button>}
        </section>

        <aside className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Best time to post</h2>
          <ul className="space-y-1.5">
            {b.best.map((t) => (
              <li key={t.platform} className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3.5 text-sm text-ticket-ink ${PAPER[t.platform]}`}>
                <span className="font-medium">{name(t.platform)}</span><b>{t.now ? "Now is good" : t.next}</b>
              </li>
            ))}
          </ul>
          <p className="text-xs leading-relaxed text-zinc-600">UK time. These are general selling tips, not figures from the sites.</p>
        </aside>
      </div>

      <AlertsButton />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">For sale now</h2>
          <div role="group" aria-label="Show one site" className="flex w-full gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-surface p-1 sm:w-fit">
            {(["all", ...PLATFORMS] as const).map((f) => (
              <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-brand-600 sm:min-h-8 ${filter === f ? (f === "all" ? "bg-field text-white" : `${PAPER[f]} text-ticket-ink`) : "text-zinc-700 hover:bg-zinc-100"}`}>
                {f === "all" ? "All" : name(f)} <span className="tabular-nums">{f === "all" ? b.rows.length : b.live[f]}</span>
              </button>
            ))}
          </div>
        </div>
        {tracked && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-700">
            <p>{up || down ? <>Compared with the day before, <b>{up}</b> {up === 1 ? "item is" : "items are"} getting more views and <b>{down}</b> {down === 1 ? "is" : "are"} getting fewer.</> : "Vintify is tracking your views. It needs about two days of readings to say what's going up or down."}</p>
            <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort items">
              {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        )}
        {rows.length ? (
          <div className="card divide-y divide-zinc-200">{rows.map((r) => <Row key={r.key} r={r} act={act} busy={working} />)}</div>
        ) : (
          <EmptyState icon={Shirt} title={filter === "all" ? "Nothing up for sale yet" : `Nothing on ${name(filter)} yet`} body="Open an item and follow the steps to post it. Already selling on Vinted or Depop? Add your page below." action={<Link href="/inventory?status=ready" className="btn-primary">See items ready to post</Link>} />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">Where this comes from</h2>
        <ul className="grid gap-x-8 gap-y-5 text-sm md:grid-cols-3">
          <li><Site p="ebay" /><p className="mt-1.5 leading-relaxed text-zinc-600">{b.ebay === "on" ? "Connected. Vintify checks for sales about every 15 minutes." : b.ebay === "off" ? <>Not connected. <Link className="font-medium text-brand-700 underline" href="/settings">Connect eBay</Link> with a business account and Vintify spots sales by itself. Otherwise, mark eBay sales yourself.</> : "eBay selling isn't switched on yet, so mark eBay sales yourself."}</p></li>
          {(["vinted", "depop"] as const).map((p) => (
            <li key={p}><Site p={p} /><p className="mt-1.5 leading-relaxed text-zinc-600">{b.pages[p] ? `Your page was last read ${new Date(b.pages[p]!).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.` : <>On a computer, open your own {name(p)} page, click the green Vintify button and choose <b>Add my page to Selling</b>. <Link className="font-medium text-brand-700 underline" href="/extension">Get the extension</Link></>}</p></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Figure({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="min-w-0 px-3 py-3.5 sm:px-5 sm:py-4">
      <dt className="text-xs text-zinc-600 sm:text-sm">{label}</dt>
      <dd className="mt-0.5"><span className="block text-xl font-semibold text-ink tabular-nums sm:text-2xl">{value}</span><span className="block text-xs leading-snug text-zinc-600">{hint}</span></dd>
    </div>
  );
}

const Site = ({ p }: { p: Platform }) => <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800"><span className={`h-3.5 w-5 rounded-[3px] ${PAPER[p]}`} aria-hidden="true" />{name(p)}</span>;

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
    : t.kind === "repost" ? { h: `Freshen it up on ${name(t.platform)}`, d: t.detail }
    : { h: "Ready to post", d: "The listing is written but it isn't up anywhere yet." };
  return (
    <div className="p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 md:flex-nowrap">
        <Thumb src={t.image} />
        <div className="min-w-0 flex-1 basis-[60%] md:basis-0">
          <div className="flex items-center gap-2 font-semibold text-ink"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ${c}`}><Icon className="h-3.5 w-3.5" /></span>{text.h}</div>
          <div className="mt-0.5 truncate text-sm font-medium text-zinc-700">{t.name}</div>
          <p className="text-sm text-zinc-600">{text.d}</p>
        </div>
        {!selling && (
          <div className="flex w-full gap-2 *:min-h-11 *:flex-1 md:w-auto md:shrink-0 md:*:min-h-9 md:*:flex-none">
            {t.kind === "delist" && <>{t.url && <Open url={t.url} p={t.platform} />}<button className="btn-primary btn-sm" disabled={busy} onClick={() => act(t.key, `/api/items/${t.itemId}/platforms`, { platform: t.platform, action: "delisted" })}>I&apos;ve removed it</button></>}
            {t.kind === "sold" && <><button className="btn-ghost btn-sm" disabled={busy} onClick={() => act(t.key, `/api/page-listings/${t.pageId}`, { action: "removed" })}>No, I took it down</button><button className="btn-primary btn-sm" disabled={busy} onClick={() => setSelling(true)}>Yes, it sold</button></>}
            {t.kind === "repost" && <>{t.url && <Open url={t.url} p={t.platform} />}{t.itemId ? <Link className="btn-ghost btn-sm" href={`/items/${t.itemId}`}>See tips</Link> : <button className="btn-ghost btn-sm" disabled={busy} onClick={() => act(t.key, `/api/page-listings/${t.pageId}`, { action: "removed" })}>I&apos;ve taken it down</button>}</>}
            {t.kind === "post" && <Link className="btn-ghost btn-sm" href={`/items/${t.itemId}`}>Post it</Link>}
          </div>
        )}
      </div>
      {selling && t.kind === "sold" && <SoldForm sites={[{ platform: t.platform, price: t.price }]} busy={busy} onCancel={() => setSelling(false)} onSave={(_p, price) => act(t.key, `/api/page-listings/${t.pageId}`, { action: "sold", price })} />}
    </div>
  );
}

function Row({ r, act, busy }: { r: BoardRow; act: Act; busy: boolean }) {
  const [selling, setSelling] = useState(false);
  const title = <span className="line-clamp-2 font-semibold text-ink">{r.name}</span>;
  return (
    <div className="p-4">
      <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 xl:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,28rem)_auto]">
        <Thumb src={r.image} />
        <div className="min-w-0">{r.itemId ? <Link href={`/items/${r.itemId}`} className="hover:underline">{title}</Link> : title}</div>
        <button className="btn-ghost btn-sm min-h-11 xl:order-last xl:min-h-9" disabled={busy || selling} onClick={() => setSelling(true)}>It sold</button>
        {/* One column per site on wide screens, so a gap shows where an item isn't up yet. */}
        <ul className="col-span-full grid grid-cols-2 gap-2 sm:grid-cols-3 xl:col-span-1">
          {PLATFORMS.map((p) => { const l = r.listings.find((x) => x.platform === p); return l ? <Ticket key={p} l={l} /> : <li key={p} className="hidden h-[2.85rem] place-items-center rounded-[0.6rem] border border-dashed border-zinc-300 text-xs text-zinc-600 sm:grid">Not on {name(p)}</li>; })}
        </ul>
      </div>
      {selling && <SoldForm sites={r.listings} busy={busy} onCancel={() => setSelling(false)} onSave={(platform, price) => r.itemId
        ? act(r.key, `/api/items/${r.itemId}/platforms`, { platform, action: "sold", price })
        : act(r.key, `/api/page-listings/${r.pageId}`, { action: "sold", price })} />}
    </div>
  );
}

/** A listing as its price ticket, with how it's doing underneath. */
function Ticket({ l }: { l: BoardListing }) {
  const face = (
    <>
      <span className="min-w-0"><span className="block font-semibold">{name(l.platform)}</span>{l.listedAt && <span className="block text-xs whitespace-nowrap" suppressHydrationWarning>{daysUp(l.listedAt)}</span>}</span>
      <span className="text-base font-bold tabular-nums">{l.price != null ? pounds(l.price) : ""}</span>
    </>
  );
  const cls = `ticket ticket-sm ticket-${l.platform}`;
  return (
    <li className="min-w-0 text-xs">
      {l.url ? <a href={l.url} target="_blank" rel="noopener noreferrer" className={cls} title={`Open on ${name(l.platform)}`}>{face}</a> : <span className={cls}>{face}</span>}
      {(l.views != null || l.likes != null || (l.health && l.health.level !== "new")) && (
        <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 px-1 text-zinc-600 tabular-nums">
          {l.views != null && <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" aria-hidden="true" />{l.views}<span className="sr-only"> views</span></span>}
          {l.likes != null && <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5" aria-hidden="true" />{l.likes}<span className="sr-only"> likes</span></span>}
          {l.trend && <TrendText t={l.trend} />}
          {l.health && l.health.level !== "new" && <span title={l.health.detail} className={`font-medium ${HEALTH[l.health.level]}`}>{l.health.level === "check" ? "Add its views" : l.health.title}</span>}
        </span>
      )}
    </li>
  );
}

/** How many views (or likes, when views aren't known) it picked up lately, and whether that's more or fewer than before. */
function TrendText({ t }: { t: Trend }) {
  const n = t.views ?? t.likes ?? 0;
  const what = t.views != null ? "view" : "like";
  const Icon = t.direction === "up" ? TrendingUp : t.direction === "down" ? TrendingDown : null;
  const more = t.direction === "up" ? "More than the day before" : t.direction === "down" ? "Fewer than the day before" : t.direction === "same" ? "About the same as the day before" : "Not enough readings to compare yet";
  return (
    <span title={more} className={`inline-flex items-center gap-1 ${t.direction === "up" ? "font-medium text-brand-700" : t.direction === "down" ? "font-medium text-amber-800" : ""}`}>
      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}+{n} {what}{n === 1 ? "" : "s"} in {t.hours >= 24 ? "a day" : `${t.hours}h`}{(t.direction === "up" || t.direction === "down") && `, was ${t.previous}`}<span className="sr-only">. {more}</span>
    </span>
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
        <label className="block"><span className="label mb-1 block">Sold on</span>
          <select className="input" value={platform} onChange={(e) => { const s = sites.find((x) => x.platform === e.target.value)!; setPlatform(s.platform); setPrice(s.price ? String(s.price) : ""); }}>
            {sites.map((s) => <option key={s.platform} value={s.platform}>{name(s.platform)}</option>)}
          </select>
        </label>
      )}
      <label className="block"><span className="label mb-1 block">Sold for £</span><input className="input w-24" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={bad} /></label>
      <button className="btn-primary" disabled={busy || bad}>Mark sold</button>
      <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
    </form>
  );
}
