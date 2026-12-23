"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Item } from "@/lib/items";
import { PLATFORM_RULES } from "@/lib/platforms";
import { amount, SoldForm } from "@/components/SoldForm";
import { PAPER, STATUS_BADGE, STATUS_LABEL } from "@/components/ui";
import { jsonBody, send } from "@/lib/send";
import SellHelper from "./SellHelper";
import type { EbayStatus } from "../../settings/EbaySelling";
import { CONDITIONS } from "@/lib/conditions";
import { PLATFORMS, type Condition, type ItemAttributes, type ListingDraft, type Platform } from "@/lib/types";

type StatusAction = "listed" | "sold" | "delisted" | "unsold";
type StatusExtra = { url?: string; price?: number | null; paid?: number | null };

/** Where a seller starts when they fill in the details themselves. */
const BLANK: ItemAttributes = { brand: "", item_type: "", category: "", gender: "unisex", size: "", colour: "", material: "", condition: "very_good", flaws: [], style_keywords: [], era: "", model_name: "", search_query: "", confidence: 1 };
const pretty = (s: string) => s.replace(/_/g, " ");

async function call(url: string, init?: RequestInit): Promise<Item> {
  const res = await send<Item>(url, { headers: { "Content-Type": "application/json" }, ...init }, 300_000);
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

export default function ItemView({ initial, auto, skipped = 0 }: { initial: Item; auto: boolean; skipped?: number }) {
  const router = useRouter();
  const [item, setItem] = useState(initial);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [platforms, setPlatforms] = useState<Platform[]>([...PLATFORMS]);
  const ran = useRef(false);
  /** Typing that isn't saved yet, so the AI buttons can ask before replacing it. */
  const [byHand, setByHand] = useState(false);
  const [unsaved, setUnsaved] = useState({ details: false, listings: false });
  const onDetailsDirty = useCallback((d: boolean) => setUnsaved((u) => (u.details === d ? u : { ...u, details: d })), []);
  const onListingsDirty = useCallback((d: boolean) => setUnsaved((u) => (u.listings === d ? u : { ...u, listings: d })), []);
  const [skippedNote] = useState(skipped); // kept after the address is tidied up

  const run = useCallback(async (label: string, fn: () => Promise<Item>) => {
    setStep(label);
    setError("");
    try {
      const next = await fn();
      setItem(next);
      return next;
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      setStep(null);
    }
  }, []);

  const identify = () => (!unsaved.details || confirm("Your changes to the item details aren't saved. Replace them?")) && void run("Reading your photos. This takes about half a minute…", () => call(`/api/items/${item.id}/identify`, { method: "POST" })).catch(() => {});
  const price = () => void run("Checking what similar items cost on eBay…", () => call(`/api/items/${item.id}/price`, { method: "POST" })).catch(() => {});
  const write = () => (!unsaved.listings || confirm("Your changes to the listings aren't saved. Replace them with a new version?")) && void run("Writing your listings…", () => call(`/api/items/${item.id}/listings`, { method: "POST", body: JSON.stringify({ platforms }) })).catch(() => {});

  useEffect(() => {
    if (!auto || ran.current) return;
    ran.current = true;
    (async () => {
      try {
        let cur = item;
        if (!cur.attributes) cur = await run("Reading your photos. This takes about half a minute…", () => call(`/api/items/${cur.id}/identify`, { method: "POST" }));
        if (!cur.pricing) cur = await run("Checking what similar items cost on eBay…", () => call(`/api/items/${cur.id}/price`, { method: "POST" }));
        if (!cur.listings) await run("Writing your listings…", () => call(`/api/items/${cur.id}/listings`, { method: "POST", body: "{}" }));
        router.replace(`/items/${cur.id}`);
      } catch {}
    })();
  }, [auto, item, run, router]);

  const save = (patch: Partial<Item>) => run("Saving…", () => call(`/api/items/${item.id}`, { method: "PATCH", body: JSON.stringify(patch) })).catch(() => {});
  const saveDetails = (d: ItemAttributes) => save({ attributes: { ...d, search_query: d.search_query || [d.brand, d.model_name, d.item_type].filter(Boolean).join(" ") } });
  const writeMyself = () => void run("Setting up your listings…", () => call(`/api/items/${item.id}/listings`, { method: "POST", body: JSON.stringify({ platforms, manual: true }) })).catch(() => {});
  const setStatus = (platform: Platform, action: StatusAction, more?: StatusExtra) =>
    run("Updating…", () => call(`/api/items/${item.id}/platforms`, { method: "POST", body: JSON.stringify({ platform, action, ...more }) })).then(() => true, () => false);

  async function remove() {
    if (!confirm(item.status === "sold" ? "Delete this item and its photos? The sale stays on your Profit page." : "Delete this item and its photos?")) return;
    const res = await send(`/api/items/${item.id}`, { method: "DELETE" });
    if (!res.ok) return setError(res.error);
    router.push("/inventory");
    router.refresh();
  }

  const a = item.attributes;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-ink sm:text-[28px]">{a ? `${a.brand} ${a.model_name || ""} ${a.item_type}`.replace(/\s+/g, " ").trim() || "New item" : "New item"}</h1>
        <span className={`badge ${STATUS_BADGE[item.status]}`}>{STATUS_LABEL[item.status]}{item.sold_platform ? ` on ${PLATFORM_RULES[item.sold_platform].name}` : ""}</span>
        <button onClick={remove} className="btn-ghost btn-sm ml-auto hover:text-red-600">Delete item</button>
      </div>

      {step && (
        <div className="card flex items-center gap-3 border-brand-500 bg-brand-50 p-4 text-brand-700">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" /> {step}
        </div>
      )}
      {error && <div className="card border-red-300 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {skippedNote > 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{skippedNote === 1 ? "One photo couldn't be read, so it was left out. It may be damaged or over 25 MB." : `${skippedNote} photos couldn't be read, so they were left out. They may be damaged or over 25 MB.`}</p>}

      <Photos item={item} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div><h2 className="text-base font-semibold text-ink">1. Check the details</h2><p className="text-xs text-zinc-600">Fix anything that&apos;s wrong. Buyers rely on it.</p></div>
            <button className="btn-ghost" onClick={identify} disabled={!!step}>{a ? "Read photos again" : "Read my photos"}</button>
          </div>
          {a ? <Attributes attrs={a} onSave={saveDetails} busy={!!step} onDirty={onDetailsDirty} />
            : byHand ? <Attributes attrs={BLANK} onSave={saveDetails} busy={!!step} onDirty={onDetailsDirty} />
            : <div className="space-y-3"><p className="text-sm text-zinc-600">No details yet. Let the AI read your photos, or type them in.</p><button className="btn-ghost" onClick={() => setByHand(true)} disabled={!!step}>Fill in by hand</button></div>}
        </section>

        <section className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div><h2 className="text-base font-semibold text-ink">2. See what it&apos;s worth</h2><p className="text-xs text-zinc-600">Based on similar items for sale on eBay.</p></div>
            <button className="btn-ghost" onClick={price} disabled={!!step || !a}>{item.pricing ? "Check again" : "Check prices"}</button>
          </div>
          <Pricing item={item} />
          <Paid item={item} busy={!!step} onSave={(paid) => run("Saving…", () => call(`/api/items/${item.id}`, { method: "PATCH", body: JSON.stringify({ paid }) })).catch(() => {})} />
        </section>
      </div>

      <section className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full"><h2 className="text-base font-semibold text-ink">3. Put it up for sale</h2><p className="text-xs text-zinc-600">Pick a site, check the words and price, then follow the steps underneath. You can use one site or all three.</p></div>
          <div className="flex gap-3 text-sm">
            {PLATFORMS.map((p) => (
              <label key={p} className="flex items-center gap-1">
                <input type="checkbox" checked={platforms.includes(p)} onChange={(e) => setPlatforms(e.target.checked ? [...platforms, p] : platforms.filter((x) => x !== p))} />
                {PLATFORM_RULES[p].name}
              </label>
            ))}
          </div>
          <button className="btn-ghost ml-auto" onClick={write} disabled={!!step || !a || !platforms.length}>{item.listings ? "Write again" : "Write listings"}</button>
        </div>
        {item.listings ? (
          <Listings item={item} onSave={(listings) => save({ listings })} onStatus={setStatus} onItem={setItem} onDirty={onListingsDirty} busy={!!step} />
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-zinc-600">{a ? "No listings yet. Let the AI write them, or start from your item details and write them yourself." : "Add the item details first."}</p>
            {a && <button className="btn-ghost" onClick={writeMyself} disabled={!!step || !platforms.length}>Write them myself</button>}
          </div>
        )}
      </section>
    </div>
  );
}

function Photos({ item }: { item: Item }) {
  const [showOriginal, setShowOriginal] = useState(false);
  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-ink">Photos</h2>
        <div className="flex gap-1 rounded-lg bg-zinc-100 p-1 text-sm">
          <button className={`rounded-md px-3 py-1 ${!showOriginal ? "bg-surface shadow-sm" : ""}`} onClick={() => setShowOriginal(false)}>Tidied</button>
          <button className={`rounded-md px-3 py-1 ${showOriginal ? "bg-surface shadow-sm" : ""}`} onClick={() => setShowOriginal(true)}>Original</button>
        </div>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {item.photos.map((p, i) => {
          const f = showOriginal || !p.enhanced_file ? p.original_file : p.enhanced_file;
          return (
            <a key={p.id} href={`/api/files/${f}`} download aria-label={`Save photo ${i + 1}`} className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/files/${f}`} alt="" className="h-48 w-48 rounded-xl bg-zinc-100 object-contain" />
            </a>
          );
        })}
      </div>
      <p className="text-xs text-zinc-500">Tidied photos are square, brighter and sharper. The clothes themselves aren&apos;t touched up, so marks still show. Tap a photo to save it.</p>
    </section>
  );
}

function Attributes({ attrs, onSave, busy, onDirty }: { attrs: ItemAttributes; onSave: (a: ItemAttributes) => void; busy: boolean; onDirty: (d: boolean) => void }) {
  const [a, setA] = useState(attrs);
  const savedAttrs = JSON.stringify(attrs);
  useEffect(() => setA(JSON.parse(savedAttrs)), [savedAttrs]); // only when the saved details change, so other buttons don't wipe typing
  const text = (k: keyof ItemAttributes, label: string) => (
    <label className="space-y-1">
      <span className="label">{label}</span>
      <input className="input" value={String(a[k] ?? "")} onChange={(e) => setA({ ...a, [k]: e.target.value })} />
    </label>
  );
  const dirty = JSON.stringify(a) !== savedAttrs;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  return (
    <div className="space-y-3">
      {a.confidence < 0.6 && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Vintify isn&apos;t sure about this one. Check the brand and size against the label before you list it.</p>}
      <div className="grid grid-cols-2 gap-3">
        {text("brand", "Brand")}
        {text("item_type", "Item")}
        {text("model_name", "Model name, if it has one")}
        {text("size", "Size")}
        {text("colour", "Colour")}
        {text("material", "Material")}
        {text("era", "Style or decade, like 90s")}
        <label className="space-y-1">
          <span className="label">Condition</span>
          <select className="input" value={a.condition} onChange={(e) => setA({ ...a, condition: e.target.value as Condition })}>
            {CONDITIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <span className="block text-xs text-zinc-600">{CONDITIONS.find((c) => c.id === a.condition)?.help}</span>
        </label>
      </div>
      {text("category", "Category")}
      {text("search_query", "Words used to look up the price")}
      <label className="block space-y-1">
        <span className="label">Marks or damage (one per line)</span>
        <textarea className="input" rows={2} value={a.flaws.join("\n")} onChange={(e) => setA({ ...a, flaws: e.target.value.split("\n").filter(Boolean) })} />
      </label>
      {dirty && <button className="btn-primary" disabled={busy} onClick={() => onSave(a)}>Save details</button>}
    </div>
  );
}

function Pricing({ item }: { item: Item }) {
  const p = item.pricing;
  if (!p) return <p className="text-sm text-zinc-500">Not priced yet.</p>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 text-center">
        {[["To sell fast", p.quick_sale_price], ["Suggested", p.suggested_price], ["If you can wait", p.max_price]].map(([l, v]) => (
          <div key={l} className={`rounded-xl p-3 ${l === "Suggested" ? "bg-ticket text-ticket-ink" : "bg-zinc-100 text-ink"}`}>
            <div className="text-xs">{l}</div>
            <div className="text-2xl font-semibold tabular-nums">£{v}</div>
          </div>
        ))}
      </div>
      <div className="text-xs text-zinc-500">
        {p.source === "ebay_api" ? <>From {p.stats.count} eBay listings for “{p.query}”. Most ask between £{p.stats.low.toFixed(0)} and £{p.stats.high.toFixed(0)}.</> : "Example prices, not real ones."}
      </div>
      <div>
        <div className="label mb-1">What you keep at the suggested price, after each site&apos;s fees</div>
        <div className="grid grid-cols-3 gap-2 text-sm">
          {PLATFORMS.map((pl) => (
            <span key={pl} title={PLATFORM_RULES[pl].feeNote} className={`flex flex-wrap items-baseline justify-between gap-x-2 rounded-lg px-3 py-2 text-ticket-ink ${PAPER[pl]}`}>
              {PLATFORM_RULES[pl].name} <b className="tabular-nums">£{(p.suggested_price - PLATFORM_RULES[pl].feeEstimate(p.suggested_price)).toFixed(2)}</b>
            </span>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-zinc-600">The buyer normally pays the postage. The eBay figure is for a business account. If you&apos;re a private seller clearing out your own things, eBay usually takes nothing.</p>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-600">{p.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      <div className="flex flex-wrap gap-2">
        {p.manual_check_links.map((l) => (
          <a key={l.platform} href={l.url} target="_blank" rel="noreferrer" className="btn-ghost text-xs">Search {PLATFORM_RULES[l.platform].name} ↗</a>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-medium">See the listings this came from</summary>
        <ul className="mt-2 max-h-64 divide-y overflow-y-auto text-sm">
          {p.comparables.map((c, i) => (
            <li key={i} className="flex items-center gap-2 py-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.image && <img src={c.image} alt="" className="h-8 w-8 rounded object-cover" />}
              <a href={c.url} target="_blank" rel="noreferrer" className="flex-1 truncate hover:underline">{c.title}</a>
              <span className="text-xs text-zinc-500">{c.condition}</span>
              <b>£{c.price.toFixed(2)}</b>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/** What the seller paid, and what that leaves at the suggested price. */
function Paid({ item, busy, onSave }: { item: Item; busy: boolean; onSave: (paid: number | null) => void }) {
  const saved = item.paid != null ? String(item.paid) : "";
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  const value = amount(text);
  const bad = Number.isNaN(value);
  const price = item.pricing?.suggested_price;
  return (
    <form className="border-t border-zinc-200 pt-4" onSubmit={(e) => { e.preventDefault(); if (!bad) onSave(value); }}>
      <div className="flex items-end gap-2">
        <label className="block"><span className="label mb-1 block">What you paid for it, £</span><input className="input w-32" inputMode="decimal" placeholder="Optional" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={bad} /></label>
        {value !== item.paid && <button className="btn-primary" disabled={busy || bad}>Save</button>}
      </div>
      <p className={`mt-1.5 text-xs ${bad ? "text-red-700" : "text-zinc-600"}`}>
        {bad ? "Type an amount, like 12.50."
          : item.status !== "sold" && item.paid != null && price ? <>Sell it on Vinted at £{price} and you&apos;d {price >= item.paid ? "make" : "lose"} about <b>£{Math.abs(price - item.paid).toFixed(2)}</b>.</>
          : <>Vintify uses this to work out your real <a className="font-medium text-brand-700 underline" href="/profit">profit</a>.</>}
      </p>
    </form>
  );
}

function Copy({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      className="text-xs text-brand-700 hover:underline"
      onClick={async () => { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1200); }}
    >
      {ok ? "Copied" : "Copy"}
    </button>
  );
}

function Listings({ item, onSave, onStatus, onItem, onDirty, busy }: {
  item: Item;
  onItem: (i: Item) => void;
  onDirty: (d: boolean) => void;
  onSave: (l: ListingDraft[]) => void;
  onStatus: (p: Platform, action: StatusAction, more?: StatusExtra) => Promise<boolean>;
  busy: boolean;
}) {
  const [drafts, setDrafts] = useState(item.listings!);
  const saved = JSON.stringify(item.listings);
  useEffect(() => setDrafts(JSON.parse(saved)), [saved]); // only when the saved listings change, so other buttons don't wipe typing
  const dirty = JSON.stringify(drafts) !== saved;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  const [tab, setTab] = useState<Platform>(drafts[0]?.platform ?? "vinted");
  const [url, setUrl] = useState("");
  const [selling, setSelling] = useState(false);
  const l = drafts.find((d) => d.platform === tab) ?? drafts[0];
  if (!l) return null;
  const r = PLATFORM_RULES[l.platform];
  const pl = item.platform_listings.find((x) => x.platform === l.platform);
  const update = (patch: Partial<ListingDraft>) => setDrafts(drafts.map((d) => (d.platform === l.platform ? { ...d, ...patch } : d)));
  // A cleared price is NaN here. It must not be saved as £0.
  const noPrice = drafts.filter((d) => !(d.price > 0) && d.price !== item.listings?.find((s) => s.platform === d.platform)?.price).map((d) => PLATFORM_RULES[d.platform].name);

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Which site's listing" className="flex gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-surface p-1">
        {drafts.map((d) => {
          const s = item.platform_listings.find((x) => x.platform === d.platform)?.status;
          return (
            <button key={d.platform} aria-pressed={tab === d.platform} onClick={() => { setTab(d.platform); setSelling(false); }} className={`flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-brand-600 ${tab === d.platform ? `${PAPER[d.platform]} text-ticket-ink` : "text-zinc-700 hover:bg-zinc-100"}`}>
              {PLATFORM_RULES[d.platform].name}
              {s && <span className={`rounded-full px-1.5 text-xs font-normal ${s === "needs_delist" ? "bg-[#dc2626] text-white" : tab === d.platform ? "bg-black/10" : "bg-zinc-100"}`}>{s === "needs_delist" ? "take down" : s === "delisted" ? "removed" : pretty(s)}</span>}
            </button>
          );
        })}
      </div>

      {pl?.status === "needs_delist" && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          Sold on {item.sold_platform && PLATFORM_RULES[item.sold_platform].name}. Delete this {r.name} listing now{pl.url && <> (<a className="underline" href={pl.url} target="_blank" rel="noreferrer">open it</a>)</>}, then press the button so Vintify knows.
          <button className="btn-ghost ml-3" disabled={busy} onClick={() => onStatus(l.platform, "delisted")}>I&apos;ve removed it</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          {r.titleMax > 0 && (
            <div className="space-y-1">
              <span className="flex justify-between"><label className="label" htmlFor="listing-title">Title</label><span className="flex gap-3 text-xs text-zinc-500">{l.title.length}/{r.titleMax}<Copy text={l.title} /></span></span>
              <input id="listing-title" className="input" maxLength={r.titleMax} value={l.title} onChange={(e) => update({ title: e.target.value })} />
            </div>
          )}
          <div className="space-y-1">
            <span className="flex justify-between"><label className="label" htmlFor="listing-description">Description</label><span className="flex gap-3 text-xs text-zinc-500">{l.description.length}/{r.descriptionMax}<Copy text={l.description} /></span></span>
            <textarea id="listing-description" className="input font-mono text-xs" rows={12} maxLength={r.descriptionMax} value={l.description} onChange={(e) => update({ description: e.target.value })} />
          </div>
          {/_{2,}/.test(l.description) && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Fill in the blanks marked __ before you post, or delete that line. Lay the item flat: “pit to pit” is straight across from armpit to armpit, and length is from the collar to the hem.</p>}
          {dirty && (
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn-primary" disabled={busy || noPrice.length > 0} onClick={() => onSave(drafts)}>Save listing edits</button>
              {noPrice.length > 0 && <span role="alert" className="text-sm text-red-700">Enter a price above £0 for {noPrice.join(" and ")} to save.</span>}
            </div>
          )}
        </div>
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="label">Price (£)</span>
            <input className="input" type="number" min={0.01} step="any" inputMode="decimal" aria-invalid={!(l.price > 0)} value={Number.isFinite(l.price) ? l.price : ""} onChange={(e) => update({ price: e.target.value === "" ? NaN : Number(e.target.value) })} />
          </label>
          <div className="space-y-1">
            <span className="label">Choose these on {r.name}&apos;s form</span>
            <dl className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 text-sm">
              {Object.entries(l.fields).map(([k, v]) => (
                <div key={k} className="flex items-center gap-2 px-3 py-1.5">
                  <dt className="w-24 shrink-0 text-zinc-500">{k}</dt>
                  <dd className="min-w-0 flex-1 break-words">{v}</dd>
                  <Copy text={v} />
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      {l.platform === "ebay" && item.status !== "sold" && <EbayPublish item={item} dirty={dirty} onItem={onItem} />}
      {l.platform === "vinted" && item.status !== "sold" && <p className="text-xs text-zinc-600">Buying things to sell for a profit? Vinted wants you to use a Pro seller account. <a className="font-medium text-brand-700 underline" href="/guide#account">What that means</a></p>}
      {item.status !== "sold" && <SellHelper item={item} listing={l} onItem={onItem} onRefreshed={() => void onStatus(l.platform, "listed")} busy={busy} />}

      <div className="space-y-3 rounded-xl bg-zinc-50 p-4">
        {item.status !== "sold" && (
          <div>
            <div className="text-sm font-semibold text-ink">{pl?.status === "live" ? `It's up on ${r.name}` : `Is it up on ${r.name}? Tell Vintify`}</div>
            <p className="text-xs text-zinc-600">{pl?.status === "live"
              ? <>Sold it? Press <b>It sold here</b> and Vintify reminds you to take it down everywhere else. Took it down without selling? Press <b>I took it down</b>.</>
              : <>Then Vintify can remind you to take it down everywhere else when it sells, so you never sell it twice. To get the link, open your listing on {r.name}, tap <b>Share</b> and copy it.</>}</p>
          </div>
        )}
        {item.status !== "sold" && selling && <SoldForm sites={[{ platform: l.platform, price: l.price > 0 ? l.price : null }]} paid={item.paid} busy={busy} onCancel={() => setSelling(false)} onSave={async (p, price, paid) => { if (await onStatus(p, "sold", { price, paid })) setSelling(false); }} />}
        {item.status !== "sold" ? !selling && (
          <div className="flex flex-wrap items-center gap-2">
            <input className="input max-w-xs" aria-label={`Link to your ${r.name} listing`} placeholder={`Paste the ${r.name} link (optional)`} value={url} onChange={(e) => setUrl(e.target.value)} />
            <button className="btn-ghost" disabled={busy} onClick={async () => { if (await onStatus(l.platform, "listed", { url })) setUrl(""); }}>{pl?.status === "live" ? "Save new link" : "It's up for sale"}</button>
            {pl?.status === "live" && <button className="btn-ghost border-violet-300 text-violet-700" disabled={busy || selling} onClick={() => setSelling(true)}>It sold here</button>}
            {pl?.status === "live" && <button className="btn-ghost" disabled={busy} onClick={() => onStatus(l.platform, "delisted")}>I took it down</button>}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-violet-700">Sold on {item.sold_platform && PLATFORM_RULES[item.sold_platform].name}{item.sold_price != null && ` for £${item.sold_price.toFixed(2)}`}. <a className="font-medium underline" href="/profit">See your profit</a></p>
            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm("Put this back up for sale in Vintify? Use this if the buyer pulled out or you pressed sold by mistake.")) void onStatus(item.sold_platform ?? l.platform, "unsold"); }}>It didn&apos;t sell after all</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** What's still to do before Vintify can post to eBay. Empty when it's ready. */
function ebayTodo(s: EbayStatus): string[] {
  if (!s.connected) return ["Connect your eBay account"];
  return [!s.postcode && "Add your postcode", s.missing.some((m) => m !== "returns") && "Choose what buyers pay for postage", s.missing.some((m) => m !== "postage" && m !== "payment") && "Choose how returns work"].filter((x): x is string => !!x);
}

interface EbayDraft { categories: { id: string; name: string; path: string }[]; categoryId: string; aspects: { name: string; required: boolean; values: string[]; freeText: boolean; value: string }[] }

function EbayPublish({ item, dirty, onItem }: { item: Item; dirty: boolean; onItem: (i: Item) => void }) {
  const pl = item.platform_listings.find((x) => x.platform === "ebay");
  const viaApi = Boolean(pl?.external_id);
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<EbayDraft | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [setup, setSetup] = useState<EbayStatus | null>(null);
  const [postageId, setPostageId] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  async function load(category?: string) {
    setBusy("load"); setErr("");
    const res = await send<EbayDraft>(`/api/items/${item.id}/ebay${category ? `?category=${category}` : ""}`);
    setBusy("");
    if (!res.ok) return setErr(res.error);
    const j = res.data;
    setD(j);
    setVals(Object.fromEntries(j.aspects.map((a: EbayDraft["aspects"][number]) => [a.name, a.value])));
  }
  /** Checks the account first, so nobody fills in the form only to be refused at the end. */
  async function start() {
    setOpen(true); setBusy("load"); setErr("");
    const res = await send<EbayStatus>("/api/ebay/status");
    setBusy("");
    if (!res.ok) return setErr(res.error);
    setSetup(res.data);
    if (res.data.error) return setErr(res.data.error);
    setPostageId(res.data.policies?.fulfillmentPolicyId ?? "");
    if (res.data.configured && res.data.accountType !== "INDIVIDUAL" && !ebayTodo(res.data).length && !d) await load();
  }
  async function publish() {
    setBusy("pub"); setErr("");
    const res = await send<Item>(`/api/items/${item.id}/ebay`, jsonBody({ categoryId: d!.categoryId, aspects: vals, postageId }), 150_000);
    setBusy("");
    if (!res.ok) return setErr(res.error);
    onItem(res.data); setOpen(false);
  }
  async function end() {
    if (!confirm("Take this off eBay? You can put it back later.")) return;
    setBusy("end"); setErr("");
    const res = await send<Item>(`/api/items/${item.id}/ebay`, { method: "DELETE" });
    setBusy("");
    if (!res.ok) return setErr(res.error);
    onItem(res.data);
  }

  const missing = d?.aspects.filter((a) => a.required && !vals[a.name]?.trim()).map((a) => a.name) ?? [];

  return (
    <div className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/50 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <div className="text-sm font-semibold text-ink">Post to eBay for me</div>
          <div className="text-xs text-zinc-600">{pl?.status === "live" && viaApi ? "Live on eBay. Posting again updates the listing with your latest edits." : "For eBay business accounts. Vintify puts it on eBay for you, with your photos, words and price."}</div>
        </div>
        {pl?.status === "live" && viaApi && <><a className="btn-ghost" href={pl.url ?? "#"} target="_blank" rel="noreferrer">View on eBay ↗</a><button className="btn-ghost" disabled={!!busy} onClick={end}>{busy === "end" ? "Ending…" : "Take it off eBay"}</button></>}
        {!open && <button className="btn-primary" onClick={start}>{pl?.status === "live" && viaApi ? "Update on eBay" : "Post to eBay"}</button>}
      </div>
      {open && (
        <div className="space-y-3">
          {dirty && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Save your listing edits first so eBay gets the latest version.</p>}
          {busy === "load" && <p className="text-sm text-zinc-500">Getting things ready…</p>}
          {setup && !setup.error && !d && !busy && (!setup.configured
            ? <p className="rounded-lg bg-surface p-3 text-sm text-zinc-700">Posting to eBay from here isn&apos;t switched on yet. Follow the steps below to list it yourself. It takes a few minutes.</p>
            : setup.accountType === "INDIVIDUAL"
              ? <p className="rounded-lg bg-surface p-3 text-sm text-zinc-700">Your eBay account is a private one, and eBay only lets business accounts post from other apps. Follow the steps below to list it yourself. <a className="font-medium text-brand-700 underline" href="/guide#account">Do I need a business account?</a></p>
              : ebayTodo(setup).length > 0 && (
                <div className="rounded-lg bg-surface p-3 text-sm text-zinc-700">
                  <p className="font-medium text-ink">Do this once before your first eBay listing:</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5">{ebayTodo(setup).map((t) => <li key={t}>{t}</li>)}</ul>
                  <a className="btn-primary btn-sm mt-3" href="/settings#ebay">Finish eBay setup</a>
                </div>
              ))}
          {d && (
            <>
              {(setup?.options.postage.length ?? 0) > 0 && (
                <label className="block space-y-1">
                  <span className="label">Postage</span>
                  <select className="input" value={postageId} onChange={(e) => setPostageId(e.target.value)}>
                    {setup!.options.postage.map((o) => <option key={o.id} value={o.id}>{o.name}{o.detail && ` (${o.detail})`}</option>)}
                  </select>
                  <span className="block text-xs text-zinc-600">Is this enough to post this item? <a className="font-medium text-brand-700 underline" href="/settings#ebay">Add another price</a></span>
                </label>
              )}
              <label className="block space-y-1">
                <span className="label">Where it goes on eBay (pick the closest)</span>
                <select className="input" value={d.categoryId} onChange={(e) => load(e.target.value)}>
                  {d.categories.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}
                </select>
              </label>
              <div>
                <span className="label">Details buyers search by (you must fill in the ones marked *)</span>
                <div className="mt-1 grid gap-2 sm:grid-cols-2">
                  {d.aspects.map((a) => (
                    <label key={a.name} className="block">
                      <span className="text-xs text-zinc-600">{a.name}{a.required && <span className="text-red-600"> *</span>}</span>
                      {!a.freeText && a.values.length ? (
                        <select className="input" value={vals[a.name] ?? ""} onChange={(e) => setVals({ ...vals, [a.name]: e.target.value })}>
                          <option value="">Choose…</option>
                          {a.values.map((v) => <option key={v}>{v}</option>)}
                        </select>
                      ) : (
                        <input className="input" list={`al-${a.name}`} value={vals[a.name] ?? ""} onChange={(e) => setVals({ ...vals, [a.name]: e.target.value })} />
                      )}
                      {a.freeText && a.values.length > 0 && <datalist id={`al-${a.name}`}>{a.values.slice(0, 50).map((v) => <option key={v} value={v} />)}</datalist>}
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn-primary" disabled={!!busy || missing.length > 0 || dirty} onClick={publish}>{busy === "pub" ? "Posting to eBay…" : `Put it on eBay for £${item.listings?.find((x) => x.platform === "ebay")?.price}`}</button>
                <button className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
                {missing.length > 0 && <span className="text-xs text-red-600">Fill in: {missing.join(", ")}</span>}
              </div>
            </>
          )}
        </div>
      )}
      {err && <p className="text-sm text-red-700">{err}{/in Settings|Go to Settings|see Settings/i.test(err) && <> · <a className="underline" href="/settings#ebay">Open Settings</a></>}</p>}
    </div>
  );
}
