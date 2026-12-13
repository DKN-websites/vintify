"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bookmark, BookmarkCheck, ExternalLink, Loader2, RefreshCw, ScanSearch, Shirt } from "lucide-react";
import { REASON } from "./DealCard";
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

/** Live results from eBay, Vinted and Depop on one screen, searched by the server so it works on phones. */
export function LiveResults({ q }: { q: string }) {
  const [data, setData] = useState<MarketSearch | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [max, setMax] = useState("");
  const [shown, setShown] = useState<Record<MarketSite, boolean>>({ ebay: true, vinted: true, depop: true });
  const [sort, setSort] = useState<Sort>("score");
  const [n, setN] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true); setError("");
    const u = new URLSearchParams({ q });
    if (Number(max) > 0) u.set("max", String(Number(max)));
    fetch(`/api/market-search?${u}`).then(async (r) => {
      const j = await r.json().catch(() => ({ error: "Something went wrong. Please try again." }));
      if (!live) return;
      if (!r.ok) { setError(j.error ?? "Something went wrong."); setData(null); } else setData(j);
    }).catch(() => live && setError("No connection. Check your signal and try again.")).finally(() => live && setLoading(false));
    return () => { live = false; };
    // max is applied when the user presses Apply (n changes), not on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, n]);

  const results = useMemo(() => {
    const list = (data?.results ?? []).filter((r) => shown[r.site]);
    if (sort === "price") return [...list].sort((a, b) => cost(a) - cost(b));
    if (sort === "new") return [...list].sort((a, b) => Date.parse(b.listed_at ?? "0") - Date.parse(a.listed_at ?? "0"));
    return list;
  }, [data, shown, sort]);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Live listings</h2>
          <p className="text-xs text-zinc-500">
            eBay, Vinted and Depop, newest first, scored against what “{q}” resells for
            {data?.resale.value ? <> (about <b>£{data.resale.value.toFixed(0)}</b>)</> : null}.
          </p>
        </div>
        <button onClick={() => setN((x) => x + 1)} disabled={loading} className="btn-ghost btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(SITE) as MarketSite[]).map((s) => {
          const st = data?.sources.find((x) => x.site === s);
          return (
            <button key={s} onClick={() => setShown((v) => ({ ...v, [s]: !v[s] }))} aria-pressed={shown[s]}
              className={`badge h-8 gap-1.5 px-3 text-xs ${shown[s] ? SITE[s].cls : "bg-zinc-100 text-zinc-500 line-through"}`}>
              {SITE[s].name}{st ? (st.ok ? ` · ${st.count}` : " · !") : ""}
            </button>
          );
        })}
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="input h-8 w-auto py-0 text-xs" aria-label="Sort">
          <option value="score">Best deals</option><option value="price">Cheapest</option><option value="new">Newest</option>
        </select>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); setN((x) => x + 1); }}>
          <input value={max} onChange={(e) => setMax(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="Max £" className="input h-8 w-20 py-0 text-xs" aria-label="Max price" />
          <button className="btn-ghost btn-sm h-8">Apply</button>
        </form>
      </div>

      {data?.sources.filter((s) => !s.ok).map((s) => (
        <div key={s.site} className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{s.error}</span>
          <a href={s.searchUrl} target="_blank" rel="noreferrer" className="font-semibold underline">Open {SITE[s.site].name}</a>
        </div>
      ))}
      {data?.demo && <p className="text-xs text-zinc-500">Sample eBay results: add the eBay keys for live ones.</p>}

      {loading && !data ? (
        <div className="card flex items-center gap-3 p-5 text-sm text-zinc-500"><Loader2 className="h-4 w-4 animate-spin" /> Searching eBay, Vinted and Depop…</div>
      ) : error ? (
        <div className="card p-5 text-sm text-red-600">{error}</div>
      ) : results.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{results.map((r) => <ResultCard key={r.id} r={r} />)}</div>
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
  const tone = r.score >= 75 ? "bg-brand-600 text-white" : r.score >= 55 ? "bg-brand-100 text-brand-800" : "bg-surface/95 text-zinc-700";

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
        {r.est_resale > 0 && <span className={`absolute top-2 right-2 rounded-md px-1.5 py-0.5 text-[11px] font-semibold shadow-soft ${tone}`} title="Deal score out of 100">{r.score}</span>}
        {r.listed_at && <span className="absolute bottom-2 right-2 rounded-md bg-surface/95 px-1.5 py-0.5 text-[11px] text-zinc-700 shadow-soft">{ago(r.listed_at)}</span>}
      </a>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="line-clamp-2 text-xs font-medium text-ink">{r.title}</div>
        {(r.size || r.brand) && <div className="truncate text-[11px] text-zinc-500">{[r.brand, r.size].filter(Boolean).join(" · ")}</div>}
        <div className="flex items-baseline justify-between gap-1">
          <span className="text-sm font-semibold">£{r.price.toFixed(2)}</span>
          {r.est_resale > 0 && <span className={`text-xs font-semibold ${r.est_profit > 0 ? "text-brand-700" : "text-zinc-400"}`}>{r.est_profit > 0 ? `+£${r.est_profit.toFixed(0)}` : "no profit"}</span>}
        </div>
        {(r.shipping > 0 || r.buyer_fee > 0) && <div className="text-[11px] text-zinc-500">£{cost(r).toFixed(2)} with {r.buyer_fee > 0 ? "buyer fee" : "postage"}</div>}
        {r.reasons.length > 0 && <div className="flex flex-wrap gap-1">{r.reasons.map((x) => <span key={x} title={REASON[x].help} className={`badge text-[10px] ${REASON[x].cls}`}>{REASON[x].label}</span>)}</div>}
        <div className="mt-auto flex items-center gap-1 pt-1">
          <a href={r.url} target="_blank" rel="noreferrer" className="btn-dark btn-sm min-w-0 flex-1 px-1.5" title={`Open on ${SITE[r.site].name}`}><ExternalLink className="h-3.5 w-3.5" /> View</a>
          <button onClick={fakeometer} disabled={checking || (r.site !== "ebay" && !r.image)} className="btn-ghost btn-sm w-8 px-0 text-fuchsia-600" title="Fakeometer: check this listing (uses one check)">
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
