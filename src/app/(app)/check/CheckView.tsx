"use client";
import { useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, ExternalLink, ImagePlus, Link2, Loader2, ScanSearch, ThumbsDown, ThumbsUp, HelpCircle, X } from "lucide-react";
import type { CheckResult } from "@/lib/ai";
import type { WorthIt } from "@/lib/check";
import { PageHeader } from "@/components/ui";

const money = (n: number) => `£${n.toFixed(2).replace(/\.00$/, "")}`;

export default function CheckView() {
  const [files, setFiles] = useState<File[]>([]);
  const [url, setUrl] = useState("");
  const [useExt, setUseExt] = useState(false);
  const [price, setPrice] = useState("");
  const [postage, setPostage] = useState("2.89");
  const [source, setSource] = useState("vinted");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [upgrade, setUpgrade] = useState(false);
  const [result, setResult] = useState<Res | null>(null);
  const linkSite = /vinted\./i.test(url) ? "vinted" : /depop\.com/i.test(url) ? "depop" : /ebay\./i.test(url) ? "ebay" : null;

  const add = (list: FileList | null) => list && setFiles((f) => [...f, ...Array.from(list).filter((x) => x.type.startsWith("image/") || /\.(heic|heif)$/i.test(x.name))].slice(0, 8));

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setUpgrade(false); setUseExt(false); setResult(null);
    const fd = new FormData();
    files.forEach((f) => fd.append("photos", f));
    if (url.trim()) fd.append("url", url.trim());
    fd.append("price", price); fd.append("postage", postage); fd.append("source", source);
    const res = await fetch("/api/check", { method: "POST", body: fd });
    const j = await res.json().catch(() => ({ error: "Something went wrong. Please try again." }));
    setBusy(false);
    if (!res.ok) { setError(j.error ?? "Something went wrong."); setUpgrade(!!j.upgrade); setUseExt(!!j.useExtension); return; }
    setResult(j);
    setTimeout(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Fakeometer and Worth it" subtitle="Found something to flip? Paste the link or add the photos. Vintify checks how likely it is to be fake and whether it's worth buying." />

      <form onSubmit={run} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <div className="card p-4">
            <label className="block"><span className="label">Paste a listing link</span>
              <div className="relative mt-1">
                <Link2 className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-zinc-400" />
                <input type="url" inputMode="url" className="input pl-9" placeholder="https://www.ebay.co.uk/itm/…" value={url}
                  onChange={(e) => { const v = e.target.value; setUrl(v); if (/depop\.com/i.test(v)) setSource("depop"); else if (/vinted\./i.test(v)) setSource("vinted"); else if (/ebay\./i.test(v)) { setSource("ebay"); setPostage(""); } }} />
              </div>
            </label>
            <p className="mt-2 text-xs text-zinc-500">
              {linkSite === "vinted" || linkSite === "depop"
                ? <>Vinted and Depop don&apos;t let other sites read their listings. Open the link in Chrome and click <b>Vintify</b>, then <b>Check this listing</b>, or add screenshots below.</>
                : <>eBay links are read automatically: photos, price and postage. For Vinted and Depop, use the Vintify extension&apos;s <b>Check this listing</b> button, or add screenshots below.</>}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-medium text-zinc-400"><span className="h-px flex-1 bg-zinc-200" />or add photos<span className="h-px flex-1 bg-zinc-200" /></div>
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}
            className="card flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed p-8 text-center transition hover:border-brand-500 sm:p-10"
          >
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-400 to-fuchsia-500 text-white shadow-soft"><ImagePlus className="h-6 w-6" /></span>
            <span className="font-medium">Add photos or screenshots</span>
            <span className="max-w-sm text-xs text-zinc-500">Best: the logo, the brand label, the care and wash tags, and any badges or zips close up. Up to 8.</span>
            <input type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={(e) => add(e.target.files)} />
          </label>
          {files.length > 0 && (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {files.map((f, i) => (
                <div key={i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={URL.createObjectURL(f)} alt="" className="aspect-square w-full rounded-lg object-cover" />
                  <button type="button" aria-label="Remove photo" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"><X className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card space-y-4 p-5">
          <label className="block"><span className="label">Where is it listed?</span>
            <select className="input mt-1" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="vinted">Vinted</option><option value="depop">Depop</option><option value="ebay">eBay</option><option value="other">Somewhere else</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">Asking price £</span><input className="input mt-1" inputMode="decimal" placeholder={linkSite === "ebay" ? "From the link" : "e.g. 25"} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
            <label className="block"><span className="label">Postage £</span><input className="input mt-1" inputMode="decimal" placeholder={linkSite === "ebay" ? "From the link" : ""} value={postage} onChange={(e) => setPostage(e.target.value)} /></label>
          </div>
          <p className="text-xs text-zinc-500">{source === "vinted" ? "Includes Vinted's buyer protection fee (70p + 5%). " : ""}Leave the price empty to see the most you should pay.</p>
          <button className="btn-primary h-11 w-full" disabled={(!files.length && !url.trim()) || busy}>
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Checking…</> : <><ScanSearch className="h-4 w-4" /> Check it</>}
          </button>
          {error && <p className="text-sm text-red-600">{error}{upgrade && <a href="/billing" className="ml-1 font-semibold underline">See plans</a>}{useExt && <a href="/settings" className="ml-1 font-semibold underline">Get the extension</a>}</p>}
          <p className="text-[11px] leading-relaxed text-zinc-400">Each check uses one item from your monthly allowance. Photos are checked and then discarded.</p>
        </div>
      </form>

      {result && <Result {...result} />}
    </div>
  );
}

type Res = { check: CheckResult; worth: WorthIt; listing?: { title: string; price: number; postage: number; url: string; image: string | null } | null };

const VERDICT = {
  worth_it: { label: "Worth it", icon: ThumbsUp, cls: "from-emerald-500 to-teal-500" },
  maybe: { label: "Maybe", icon: HelpCircle, cls: "from-amber-400 to-orange-500" },
  skip: { label: "Skip it", icon: ThumbsDown, cls: "from-rose-500 to-red-600" },
  no_price: { label: "Your max price", icon: CheckCircle2, cls: "from-sky-500 to-violet-500" },
};
const AUTH = {
  looks_genuine: "Looks genuine",
  some_doubts: "Some doubts",
  likely_fake: "Likely fake",
  cant_tell: "Can't tell from these photos",
};

function Result({ check, worth, listing }: Res) {
  const v = VERDICT[worth.verdict];
  const a = check.authenticity;
  return (
    <div id="result" className="scroll-mt-24 space-y-4">
      {listing && (
        <a href={listing.url} target="_blank" rel="noreferrer" className="card flex items-center gap-3 p-3 transition hover:shadow-lift">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {listing.image ? <img src={listing.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" /> : null}
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink">{listing.title}</span><span className="text-xs text-zinc-500">eBay · {money(listing.price)}{listing.postage ? ` + ${money(listing.postage)} postage` : " · free postage"}</span></span>
          <ExternalLink className="h-4 w-4 shrink-0 text-zinc-400" />
        </a>
      )}
      <div className="card p-5">
        <div className="text-xs font-medium text-zinc-500">We think this is</div>
        <div className="mt-0.5 text-lg font-semibold text-ink">{check.item}</div>
        <div className="text-sm text-zinc-500">{[check.brand, check.size !== "unknown" ? `Size ${check.size}` : null, check.condition].filter(Boolean).join(" · ")}</div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Fakeometer */}
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-semibold text-ink"><ScanSearch className="h-4.5 w-4.5 text-violet-500" /> Fakeometer</h2>
          {a.applies ? (
            <>
              <Gauge value={a.fake_risk} />
              <div className="mt-1 text-center">
                <div className="text-2xl font-semibold text-ink">{a.fake_risk}<span className="text-base font-normal text-zinc-500">/100 fake risk</span></div>
                <div className={`mt-1 inline-flex badge ${a.verdict === "likely_fake" ? "bg-red-50 text-red-700" : a.verdict === "looks_genuine" ? "bg-brand-50 text-brand-700" : "bg-amber-50 text-amber-800"}`}>{AUTH[a.verdict]}</div>
              </div>
              <List title="Good signs" items={a.good_signs} icon={<CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />} />
              <List title="Red flags" items={a.red_flags} icon={<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />} />
              <List title="Ask the seller for" items={a.ask_seller_for} icon={<Camera className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />} />
              <p className="mt-4 text-[11px] leading-relaxed text-zinc-400">An AI opinion from photos, not a guarantee. For expensive items, use a professional legit-check service too.</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-zinc-600">Fakes aren&apos;t a real concern for this brand, so there&apos;s nothing to check.</p>
          )}
        </section>

        {/* Worth it */}
        <section className="card overflow-hidden">
          <div className={`flex items-center gap-3 bg-gradient-to-br p-5 text-white ${v.cls}`}>
            <v.icon className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-white/80">Worth it?</div>
              <div className="text-2xl font-semibold">{worth.verdict === "no_price" ? (worth.max_buy > 0 ? `Pay up to ${money(worth.max_buy)}` : "Don't buy") : v.label}</div>
            </div>
          </div>
          <div className="space-y-3 p-5 text-sm">
            <p className="text-zinc-700">{worth.reason}</p>
            <dl className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
              <Row k="Resells for about" v={money(worth.resale)} sub={worth.resale_source === "ebay" ? `From ${worth.comparables} eBay listings` : `AI estimate · ${money(check.resale.low)}–${money(check.resale.high)}`} />
              {worth.cost != null && <Row k="Your cost" v={money(worth.cost)} sub="Price, postage and buyer fee" />}
              {worth.profit != null && <Row k="Profit after selling" v={money(worth.profit)} strong={worth.profit >= 0 ? "text-brand-700" : "text-red-600"} sub="After your postage and selling fees" />}
              <Row k="Most you should pay" v={worth.max_buy > 0 ? money(worth.max_buy) : "–"} sub="Leaves about £8 profit" />
              <Row k="Sells" v={check.resale.sell_speed === "fast" ? "Quickly" : check.resale.sell_speed === "slow" ? "Slowly" : "At a normal pace"} />
            </dl>
            <p className="text-xs text-zinc-500">{check.resale.reasoning}</p>
          </div>
        </section>
      </div>
    </div>
  );
}

function Row({ k, v, sub, strong }: { k: string; v: string; sub?: string; strong?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0"><dt className="text-zinc-600">{k}</dt>{sub && <div className="truncate text-[11px] text-zinc-400">{sub}</div>}</div>
      <dd className={`font-semibold ${strong ?? "text-ink"}`}>{v}</dd>
    </div>
  );
}

function List({ title, items, icon }: { title: string; items: string[]; icon: React.ReactNode }) {
  if (!items.length) return null;
  return (
    <div className="mt-4">
      <div className="text-xs font-semibold text-zinc-500">{title}</div>
      <ul className="mt-1.5 space-y-1.5 text-sm text-zinc-700">{items.map((t) => <li key={t} className="flex gap-2">{icon}<span>{t}</span></li>)}</ul>
    </div>
  );
}

/** Half-circle meter: green (genuine) → amber → red (fake), with a needle at the risk score. */
function Gauge({ value }: { value: number }) {
  const v = Math.max(0, Math.min(100, value));
  const angle = Math.PI * (1 - v / 100);
  const nx = 100 + 70 * Math.cos(angle), ny = 100 - 70 * Math.sin(angle);
  return (
    <svg viewBox="0 0 200 124" className="mx-auto mt-3 w-full max-w-[260px]" role="img" aria-label={`Fake risk ${v} out of 100`}>
      <defs>
        <linearGradient id="fakeo" x1="0" x2="1"><stop offset="0" stopColor="#10b981" /><stop offset=".5" stopColor="#f59e0b" /><stop offset="1" stopColor="#ef4444" /></linearGradient>
      </defs>
      <path d="M 15 100 A 85 85 0 0 1 185 100" fill="none" stroke="url(#fakeo)" strokeWidth="16" strokeLinecap="round" />
      <line x1="100" y1="100" x2={nx} y2={ny} stroke="currentColor" strokeWidth="4" strokeLinecap="round" className="text-ink" />
      <circle cx="100" cy="100" r="7" fill="currentColor" className="text-ink" />
      <text x="15" y="122" fontSize="9" textAnchor="middle" fill="currentColor" className="text-zinc-500">Real</text>
      <text x="185" y="122" fontSize="9" textAnchor="middle" fill="currentColor" className="text-zinc-500">Fake</text>
    </svg>
  );
}
