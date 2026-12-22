"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bookmark, BookmarkCheck, ExternalLink, Loader2, RefreshCw, ScanSearch, Shirt } from "lucide-react";
import { REASON } from "./DealCard";
import { EXTENSION_FILE, EXTENSION_VERSION, EXTENSION_ZIP, SEARCH_NEEDS } from "@/lib/extension-version";
import { useVintedVisit, vintedUrl, vintedVisit } from "@/lib/extension-bridge";
import type { MarketResult, MarketSearch, MarketSite } from "@/lib/market-search";

const SITE: Record<MarketSite, { name: string; cls: string }> = {
  ebay: { name: "eBay", cls: "bg-sky-600 text-white" },
  vinted: { name: "Vinted", cls: "bg-teal-600 text-white" },
  depop: { name: "Depop", cls: "bg-rose-600 text-white" },
};
type Sort = "score" | "price" | "new";
const cost = (r: MarketResult) => r.price + r.shipping + r.buyer_fee;
const ago = (iso: string | null) => {
  if (!iso) return "";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4";

/** Sites you hunt for deals on. Depop is for selling only. */
const SEARCHED: MarketSite[] = ["ebay", "vinted"];

/**
 * Live results on one screen. The server searches eBay. For Vinted, the user presses a button that
 * opens the search there, and their extension reads that one page and brings them back.
 */
export function LiveResults({ q, counted = false }: { q: string; counted?: boolean }) {
  const router = useRouter();
  const [data, setData] = useState<MarketSearch | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [max, setMax] = useState("");
  const [applied, setApplied] = useState(0); // max price in use, set by Apply
  const [shown, setShown] = useState<Record<MarketSite, boolean>>({ ebay: true, vinted: true, depop: true });
  const [sort, setSort] = useState<Sort>("score");
  const [n, setN] = useState(0);
  const visit = useVintedVisit();
  const needsExtension = visit.state === "missing" || visit.state === "old";
  const press = useRef(0);
  const [vinted, setVinted] = useState<{ busy: boolean; results: MarketResult[] | null; error: string }>({ busy: false, results: null, error: "" });

  useEffect(() => {
    let live = true;
    setLoading(true); setError("");
    const u = new URLSearchParams({ q });
    if (Number(max) > 0) u.set("max", String(Number(max)));
    fetch(`/api/market-search?${u}`).then(async (r) => {
      const j = await r.json().catch(() => ({ error: "Something went wrong. Please try again." }));
      if (!live) return;
      if (!r.ok) { setError(j.error ?? "Something went wrong."); setData(null); } else { setData(j); if (counted) router.refresh(); } // refresh updates "searches used" in the sidebar
    }).catch(() => live && setError("No connection. Check your signal and try again.")).finally(() => live && setLoading(false));
    return () => { live = false; };
    // max is applied when the user presses Apply (n changes), not on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, n]);

  // Runs on the click that opens Vinted (a normal link), so the user opens the page, not the extension.
  async function searchVinted() {
    const mine = ++press.current; // pressing again replaces the last one
    const price = Number(max) > 0 ? Number(max) : null;
    setVinted((v) => ({ ...v, busy: true, error: "" }));
    let next: { results?: MarketResult[]; error: string };
    try {
      const found = await vintedVisit(q);
      if (!found.ok) throw new Error(found.error);
      const r = await fetch("/api/market-search/vinted", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q, max: price, listings: found.listings ?? [] }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      next = { results: j.results, error: "" };
      if (counted) router.refresh();
    } catch (e) { next = { error: (e as Error)?.message || "Couldn't bring the Vinted results back." }; }
    if (mine === press.current) setVinted((v) => ({ busy: false, results: next.results ?? v.results, error: next.error }));
  }

  // Fresh Vinted results replace the same listings found earlier.
  const all = useMemo(() => {
    const fresh = (vinted.results ?? []).filter((r) => !applied || r.price <= applied);
    const ids = new Set(fresh.map((r) => r.id));
    return [...fresh, ...(data?.results ?? []).filter((r) => !ids.has(r.id))]
      .sort((a, b) => (b.worth ?? -1) - (a.worth ?? -1) || b.score - a.score);
  }, [data, vinted.results, applied]);

  const results = useMemo(() => {
    const list = all.filter((r) => shown[r.site]);
    if (sort === "price") return [...list].sort((a, b) => cost(a) - cost(b));
    if (sort === "new") return [...list].sort((a, b) => Date.parse(b.listed_at ?? "0") - Date.parse(a.listed_at ?? "0"));
    return list;
  }, [all, shown, sort]);
  const main = results.filter((r) => !r.off_topic), others = results.filter((r) => r.off_topic);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Live listings</h2>
          <p className="text-xs text-zinc-500">
            Best first. “Worth it” is a score out of 10. Profit is what you might make reselling on Vinted or Depop, after postage and costs, based on what “{q}” sells for
            {data?.resale.value ? <> (about <b>£{data.resale.value.toFixed(0)}</b>)</> : null}.
          </p>
        </div>
        <button onClick={() => setN((x) => x + 1)} disabled={loading} className="btn-ghost btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {SEARCHED.map((s) => {
          const st = data?.sources.find((x) => x.site === s);
          return (
            <button key={s} onClick={() => setShown((v) => ({ ...v, [s]: !v[s] }))} aria-pressed={shown[s]}
              className={`badge h-8 gap-1.5 px-3 text-xs ${shown[s] ? SITE[s].cls : "bg-zinc-100 text-zinc-500 line-through"}`}>
              {SITE[s].name}{s === "vinted" && vinted.results ? ` · ${all.filter((r) => r.site === "vinted").length}` : st ? (st.ok || st.count ? ` · ${st.count}` : s === "ebay" ? " · !" : "") : ""}
            </button>
          );
        })}
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="input h-8 w-auto py-0 text-xs" aria-label="Sort">
          <option value="score">Best deals</option><option value="price">Cheapest</option><option value="new">Newest</option>
        </select>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); setApplied(Number(max) || 0); setN((x) => x + 1); }}>
          <input value={max} onChange={(e) => setMax(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="Max £" className="input h-8 w-20 py-0 text-xs" aria-label="Max price" />
          <button className="btn-ghost btn-sm h-8">Apply</button>
        </form>
      </div>

      {data?.sources.filter((s) => !s.ok && s.site === "ebay").map((s) => (
        <div key={s.site} className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{s.error}</span>
          <a href={s.searchUrl} target="_blank" rel="noreferrer" className="font-semibold underline">Open eBay</a>
        </div>
      ))}
      {visit.state === "ready" && !error && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-3 text-xs text-teal-800">
          <div className="min-w-0 flex-1 basis-64" aria-live="polite">
            {vinted.busy ? <p className="flex items-center gap-2"><Loader2 className="h-4 w-4 shrink-0 animate-spin" /> Reading Vinted. You&apos;ll be brought back here in a few seconds…</p>
              : vinted.error ? <p className="flex items-center gap-2 text-amber-800"><AlertTriangle className="h-4 w-4 shrink-0" /> {vinted.error}</p>
              : vinted.results ? <p>{vinted.results.length ? "Vinted results added below." : "Vinted had no listings to read for this search."}</p>
              : (
                <>
                  <p className="text-sm font-semibold">This brings Vinted results back to Vintify</p>
                  <ol className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
                    <li><b>1.</b> Vinted opens in a new tab.</li>
                    <li><b>2.</b> Vintify reads the results. Don&apos;t click anything.</li>
                    <li><b>3.</b> You&apos;re brought back here in a few seconds, with the Vinted results added.</li>
                  </ol>
                </>
              )}
            <p className="mt-1">Vinted sees this as your visit, and it may count reading the page as automated, so it isn&apos;t risk-free.</p>
          </div>
          <a href={vintedUrl(q, Number(max) > 0 ? Number(max) : null)} target="_blank" rel="noreferrer" onClick={searchVinted} className="btn-primary btn-sm"><ExternalLink className="h-3.5 w-3.5" /> {vinted.results || vinted.error ? "Search Vinted again" : "Search Vinted and come back"}</a>
        </div>
      )}
      {needsExtension && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 shrink-0" /> {visit.state === "old" ? `Your Vintify extension is version ${visit.version}. Search needs ${SEARCH_NEEDS} or newer` : "This page can't find your Vintify extension"}</p>
          {visit.state === "missing" && <p className="mt-1 text-xs">Just installed it? <button onClick={() => window.location.reload()} className="font-semibold underline">Refresh this page</button>. Otherwise:</p>}
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs">
            <li><a href={EXTENSION_ZIP} download={`${EXTENSION_FILE}.zip`} className="font-semibold underline">Download version {EXTENSION_VERSION}</a> and unzip it (right-click, <b>Extract All</b>).</li>
            <li>In Chrome, go to <b>chrome://extensions</b> and turn on <b>Developer mode</b>. Press <b>Remove</b> on every Vintify already there.</li>
            <li>Click <b>Load unpacked</b> and pick the new <b>{EXTENSION_FILE}</b> folder, not an older one.</li>
            <li>Check the Vintify box there says <b>{EXTENSION_VERSION}</b>, then come back and refresh this page.</li>
          </ol>
        </div>
      )}
      {(() => {
        const closed = data?.sources.filter((s) => !s.ok && s.site !== "ebay" && !(s.site === "vinted" && !needsExtension)) ?? [];
        if (!closed.length) return null;
        return (
          <div className="rounded-2xl border border-zinc-200 bg-surface p-3 text-xs text-zinc-600">
            <p>
              {closed.map((s) => SITE[s.site].name).join(" and ")} {closed.length > 1 ? "don't" : "doesn't"} let other apps search {closed.length > 1 ? "them" : "it"}, so tap to search there.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {closed.map((s) => (
                <a key={s.site} href={s.searchUrl} target="_blank" rel="noreferrer" className={`btn-sm inline-flex items-center gap-1.5 rounded-xl px-3 font-semibold ${SITE[s.site].cls}`}>
                  <ExternalLink className="h-3.5 w-3.5" /> Search on {SITE[s.site].name}
                </a>
              ))}
            </div>
          </div>
        );
      })()}
      {data?.demo && <p className="text-xs text-zinc-500">These are example results, not real listings.</p>}

      {loading && !data && !results.length ? (
        <div className="card flex items-center gap-3 p-5 text-sm text-zinc-500"><Loader2 className="h-4 w-4 animate-spin" /> Searching…</div>
      ) : error && !results.length ? (
        <div className="card p-5 text-sm text-red-600">{error}</div>
      ) : results.length ? (
        <>
          {main.length > 0 ? <div className={GRID}>{main.map((r) => <ResultCard key={r.id} r={r} />)}</div> : <p className="text-sm text-zinc-600">Nothing matched “{q}” closely.</p>}
          {others.length > 0 && (
            <details className="pt-2" open={!main.length}>
              <summary className="cursor-pointer text-sm font-medium text-zinc-700">{others.length} other result{others.length === 1 ? "" : "s"} that may not be “{q}”</summary>
              <div className={`mt-3 ${GRID}`}>{others.map((r) => <ResultCard key={r.id} r={r} />)}</div>
            </details>
          )}
        </>
      ) : data ? (
        <div className="card flex items-center gap-3 p-5 text-sm text-zinc-500"><Shirt className="h-4 w-4" /> No live listings found for “{q}”. Try fewer words.</div>
      ) : null}
    </section>
  );
}

function ResultCard({ r }: { r: MarketResult }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [checking, setChecking] = useState(false);
  const [msg, setMsg] = useState("");
  const tone = r.worth == null ? "" : r.worth >= 7 ? "bg-brand-600 text-white" : r.worth >= 4 ? "bg-amber-400 text-amber-950" : "bg-zinc-200 text-zinc-700";
  const fakeTone = r.fake.level === "high" ? "bg-red-50 text-red-700 ring-1 ring-red-200" : r.fake.level === "medium" ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200" : "bg-zinc-50 text-zinc-600 ring-1 ring-zinc-200";

  async function save() {
    const res = await fetch("/api/market-search/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) });
    if (res.ok) setSaved(true); else setMsg("Couldn't save it.");
  }
  async function fakeometer() {
    setChecking(true); setMsg("");
    const fd = new FormData();
    fd.append("url", r.url); fd.append("source", r.site); fd.append("price", String(r.price)); fd.append("postage", String(r.shipping)); fd.append("title", r.title);
    if (r.site !== "ebay" && r.image) fd.append("photo_url", r.image);
    const res = await fetch("/api/check", { method: "POST", body: fd });
    const j = await res.json().catch(() => ({}));
    setChecking(false);
    if (res.ok && j.id) router.push(`/check/${j.id}`);
    else setMsg(j.error ?? "The Fakeometer couldn't check this one.");
  }

  return (
    <div className="card flex flex-col overflow-hidden">
      <a href={r.url} target="_blank" rel="noreferrer" className="relative block aspect-square bg-gradient-to-br from-zinc-100 to-zinc-200">
        {r.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        ) : <div className="grid h-full place-items-center text-zinc-300"><Shirt className="h-10 w-10" strokeWidth={1.25} /></div>}
        <span className={`absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[11px] font-semibold shadow-soft ${SITE[r.site].cls}`}>{SITE[r.site].name}</span>
        {r.worth != null && <span className={`absolute top-2 right-2 rounded-md px-1.5 py-0.5 text-[11px] font-bold shadow-soft ${tone}`} title="Worth it, out of 10">{r.worth}/10</span>}
        {r.listed_at && <span className="absolute bottom-2 right-2 rounded-md bg-surface/95 px-1.5 py-0.5 text-[11px] text-zinc-700 shadow-soft">{ago(r.listed_at)}</span>}
      </a>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="line-clamp-2 text-xs font-medium text-ink">{r.title}</div>
        {(r.size || r.brand) && <div className="truncate text-[11px] text-zinc-500">{[r.brand, r.size].filter(Boolean).join(" · ")}</div>}
        <div className="text-sm font-semibold">£{r.price.toFixed(2)}</div>
        {(r.shipping > 0 || r.buyer_fee > 0) && <div className="-mt-1.5 text-[11px] text-zinc-500">£{cost(r).toFixed(2)} with {r.buyer_fee > 0 ? "buyer fee" : "postage"}</div>}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-50 p-1.5 text-center">
          <div><div className="text-[10px] text-zinc-500">Worth it</div><div className="text-xs font-bold">{r.worth != null ? `${r.worth}/10` : "?"}</div></div>
          <div><div className="text-[10px] text-zinc-500">Profit</div><div className={`text-xs font-bold ${r.est_profit > 0 ? "text-brand-700" : "text-zinc-400"}`}>{r.est_resale > 0 ? (r.est_profit > 0 ? `£${r.est_profit.toFixed(0)}` : "None") : "?"}</div></div>
        </div>
        <button type="button" onClick={fakeometer} disabled={checking || (r.site !== "ebay" && !r.image)} title={`${r.fake.reason} Tap to check the photos properly (uses one check).`}
          className={`rounded-md px-1.5 py-1 text-left text-[10px] font-medium ${fakeTone}`}>
          Fake risk: {r.fake.level === "high" ? "High" : r.fake.level === "medium" ? "Medium" : "Low"} <span className="font-normal opacity-75">· quick guess</span>
          <span className="block font-semibold underline">Check photos</span>
        </button>
        {r.from_extension && <div className="text-[10px] text-zinc-500">Found by your extension</div>}
        {r.reasons.length > 0 && <div className="flex flex-wrap gap-1">{r.reasons.map((x) => <span key={x} title={REASON[x].help} className={`badge text-[10px] ${REASON[x].cls}`}>{REASON[x].label}</span>)}</div>}
        <div className="mt-auto flex items-center gap-1 pt-1">
          <a href={r.url} target="_blank" rel="noreferrer" className="btn-dark btn-sm min-w-0 flex-1 px-1.5" title={`Open on ${SITE[r.site].name}`}><ExternalLink className="h-3.5 w-3.5" /> View</a>
          <button onClick={fakeometer} disabled={checking || (r.site !== "ebay" && !r.image)} className="btn-ghost btn-sm w-8 px-0 text-fuchsia-600" title="Fakeometer: check the photos properly (uses one check)" aria-label="Fakeometer photo check">
            {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
          </button>
          <button onClick={save} disabled={saved} className={`btn-ghost btn-sm w-8 px-0 ${saved ? "text-brand-700" : ""}`} title={saved ? "Saved" : "Save to Saved"}>
            {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </button>
        </div>
        {checking && <p className="text-[11px] text-zinc-500">Checking photos, about 20 seconds…</p>}
        {msg && <p className="text-[11px] text-red-600">{msg}</p>}
      </div>
    </div>
  );
}
