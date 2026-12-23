"use client";
import { useMemo, useState } from "react";
import { Info, Loader2, Plus, Radar, RefreshCw, Search, ShieldCheck, Trash2 } from "lucide-react";
import type { Deal, DealReason, Watch } from "@/lib/deals";
import { PLATFORM_RULES } from "@/lib/platforms";
import { jsonBody, send } from "@/lib/send";
import { DealCard, REASON } from "@/components/DealCard";
import { EmptyState, PageHeader } from "@/components/ui";

const SORTS = { score: "Best score", profit: "Highest profit", newest: "Newest" } as const;

function ago(iso: string | null) {
  if (!iso) return "never";
  const m = Math.round((Date.now() - Date.parse(iso + "Z")) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
}

export default function DealsView({ initialWatches, initialDeals, live, auto, initialQuery = "" }: { initialWatches: Watch[]; initialDeals: Deal[]; live: boolean; auto: boolean; initialQuery?: string }) {
  const [watches, setWatches] = useState(initialWatches);
  const [deals, setDeals] = useState(initialDeals);
  const [filter, setFilter] = useState<DealReason | "all">("all");
  const [watchFilter, setWatchFilter] = useState<string>("all");
  const [sort, setSort] = useState<keyof typeof SORTS>("score");
  const [form, setForm] = useState({ query: initialQuery, max_price: "", min_profit: "8", include_misspellings: true });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  const reload = async () => { const res = await send<Deal[]>("/api/deals?status=active"); if (res.ok) setDeals(res.data); };

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy("add"); setMsg("");
    const res = await send("/api/watches", jsonBody(form), 120_000);
    const j = res.data;
    setBusy(null);
    if (!res.ok) return setMsg(res.error);
    setWatches([j.watch, ...watches]);
    setForm({ ...form, query: "", max_price: "" });
    setMsg(`Saved “${j.watch.name}”. Found ${j.found} deal${j.found === 1 ? "" : "s"}.${j.notes?.length ? " " + j.notes.join(" ") : ""}`);
    reload();
  }
  async function scan(w: Watch) {
    setBusy(w.id); setMsg("");
    const res = await send(`/api/watches/${w.id}`, { method: "POST" }, 120_000);
    const j = res.data;
    setBusy(null);
    if (!res.ok) return setMsg(res.error);
    setMsg(`“${w.name}”: ${j.found} new deal${j.found === 1 ? "" : "s"}.${j.notes?.length ? " " + j.notes.join(" ") : ""}`);
    setWatches(watches.map((x) => (x.id === w.id ? { ...x, last_scan_at: new Date().toISOString().slice(0, 19).replace("T", " ") } : x)));
    reload();
  }
  async function remove(w: Watch) {
    if (!confirm(`Delete your search for “${w.name}”? The deals it found stay.`)) return;
    const res = await send(`/api/watches/${w.id}`, { method: "DELETE" });
    if (!res.ok) return setMsg(res.error);
    setWatches(watches.filter((x) => x.id !== w.id));
  }

  const shown = useMemo(() => {
    let d = deals.filter((x) => x.status !== "dismissed");
    if (filter !== "all") d = d.filter((x) => x.reasons.includes(filter));
    if (watchFilter !== "all") d = d.filter((x) => x.watch_id === watchFilter);
    return [...d].sort((a, b) => (sort === "profit" ? b.est_profit - a.est_profit : sort === "newest" ? (b.listed_at ?? b.found_at).localeCompare(a.listed_at ?? a.found_at) : b.score - a.score));
  }, [deals, filter, watchFilter, sort]);

  return (
    <div className="space-y-6">
      <PageHeader title="Deal finder" subtitle="Tell Vintify what you want to buy and resell. It looks through eBay for ones going cheap and works out the profit." />

      <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-4">
          <form onSubmit={add} className="card space-y-3 p-5">
            <h2 className="font-semibold">New search</h2>
            <label className="block space-y-1">
              <span className="label">What do you want to find?</span>
              <div className="relative"><Search className="absolute top-3 left-3 h-4 w-4 text-zinc-400" /><input className="input pl-9" placeholder="e.g. Ralph Lauren knit jumper" value={form.query} onChange={(e) => setForm({ ...form, query: e.target.value })} /></div>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1"><span className="label">Most you&apos;ll pay £</span><input className="input" type="number" min={1} placeholder="Auto" value={form.max_price} onChange={(e) => setForm({ ...form, max_price: e.target.value })} /></label>
              <label className="block space-y-1"><span className="label">Least profit £</span><input className="input" type="number" min={0} value={form.min_profit} onChange={(e) => setForm({ ...form, min_profit: e.target.value })} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={form.include_misspellings} onChange={(e) => setForm({ ...form, include_misspellings: e.target.checked })} />
              Include misspelt brands (fewer people find them)
            </label>
            <button className="btn-primary w-full" disabled={busy === "add" || form.query.trim().length < 3}>
              {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Save and search now
            </button>
            {msg && <p className="rounded-lg bg-zinc-50 p-2 text-xs text-zinc-600">{msg}</p>}
          </form>

          <div className="card p-5">
            <h2 className="font-semibold">Your searches</h2>
            {watches.length === 0 ? <p className="mt-2 text-sm text-zinc-500">None yet.</p> : (
              <ul className="mt-3 space-y-3">
                {watches.map((w) => (
                  <li key={w.id} className="rounded-xl border border-zinc-200 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{w.name}</div>
                        <div className="text-xs text-zinc-500">At least £{w.min_profit} profit{w.max_price ? `, up to £${w.max_price}` : ""} · checked {ago(w.last_scan_at)}</div>
                      </div>
                      <div className="flex gap-1">
                        <button onClick={() => scan(w)} className="btn-ghost btn-sm px-2" title="Check now" aria-label="Check now" disabled={busy === w.id}><RefreshCw className={`h-3.5 w-3.5 ${busy === w.id ? "animate-spin" : ""}`} /></button>
                        <button onClick={() => remove(w)} className="btn-ghost btn-sm px-2" title="Delete" aria-label="Delete this search"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <span className="text-zinc-600">Look yourself on</span>
                      {(["vinted"] as const).map((p) => (
                        <a key={p} href={PLATFORM_RULES[p].searchUrl(w.query)} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">{PLATFORM_RULES[p].name} ↗</a>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-surface p-5 text-sm text-zinc-600">
            <div className="flex items-center gap-2 font-semibold text-ink"><ShieldCheck className="h-4 w-4 text-brand-600" /> How this works</div>
            {!auto && <p className="mt-2">On Free, a saved search runs when you press its check button, and each check uses one of your 5 searches a week. <a href="/billing" className="font-medium text-brand-700 hover:underline">Pro</a> checks them every 30 minutes and alerts you.</p>}
            <p className="mt-2">Vintify searches eBay for you, even when your computer or phone is off.</p>
            <p className="mt-2">Vintify can&apos;t search Vinted this way. Use the Vinted link under each search, or {auto ? "" : "with Pro "}switch on <a href="/extension" className="font-medium text-brand-700 hover:underline">auto-search in the Chrome extension</a>: it checks these searches on Vinted in a background tab of your own browser every 30 minutes and saves the good deals here. Vinted doesn&apos;t allow automated browsing, so use it at your own risk.</p>
            {!live && <p className="mt-2 flex gap-1.5 text-amber-700"><Info className="mt-0.5 h-4 w-4 shrink-0" /> Searching eBay isn&apos;t switched on yet, so no real deals will appear. Searches you add are saved and start once it is. Meanwhile, use the search bar to look on Vinted and eBay yourself.</p>}
          </div>
        </aside>

        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(["all", "underpriced", "price_drop", "misspelt", "poor_listing", "new"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${filter === f ? "bg-field text-white" : "bg-surface text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50"}`}>
                {f === "all" ? `All deals · ${deals.filter((d) => d.status !== "dismissed").length}` : REASON[f].label}
              </button>
            ))}
            <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
              {watches.length > 1 && (
                <select className="input h-9 flex-1 sm:w-auto sm:flex-none" aria-label="Show one search" value={watchFilter} onChange={(e) => setWatchFilter(e.target.value)}>
                  <option value="all">All searches</option>
                  {watches.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              )}
              <select className="input h-9 flex-1 sm:w-auto sm:flex-none" aria-label="Sort deals" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>
                {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <p className="text-xs text-zinc-600">Profit is an estimate if you resell on Vinted or Depop. eBay takes about 15% from business sellers, so expect less there. Always check the listing yourself before you buy.</p>
          {shown.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((d) => <DealCard key={d.id} deal={d} onChange={(n) => setDeals(deals.map((x) => (x.id === n.id ? n : x)))} />)}
            </div>
          ) : (
            <EmptyState icon={Radar} title={watches.length ? "No deals match" : "Start your first search"} body={watches.length ? "Try another filter, or check again later. Good deals can take a few days to turn up." : "Add a brand or item you know sells. Vintify works out what it resells for, then shows you anything going well below that. Not sure? Try “Carhartt jacket” or “Levi's 501”."} />
          )}
        </section>
      </div>
    </div>
  );
}
