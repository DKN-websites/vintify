"use client";
import { useState } from "react";
import { Bookmark, BookmarkCheck, ExternalLink, Shirt, ShoppingBag, X } from "lucide-react";
import type { Deal, DealReason } from "@/lib/deals";
import { jsonBody, send } from "@/lib/send";

export const REASON: Record<DealReason, { label: string; cls: string; help: string }> = {
  underpriced: { label: "Underpriced", cls: "bg-brand-50 text-brand-700 ring-1 ring-brand-200", help: "Priced well below what it resells for" },
  misspelt: { label: "Misspelt brand", cls: "bg-violet-50 text-violet-700 ring-1 ring-violet-200", help: "Brand spelled wrong, so few buyers see it" },
  poor_listing: { label: "Weak listing", cls: "bg-amber-50 text-amber-700 ring-1 ring-amber-200", help: "Few photos or a vague title; relist it better" },
  price_drop: { label: "Price dropped", cls: "bg-red-50 text-red-700 ring-1 ring-red-200", help: "The seller lowered the price since Vintify first found it" },
  new: { label: "Just listed", cls: "bg-sky-50 text-sky-700 ring-1 ring-sky-200", help: "Listed in the last 24 hours" },
};

function ago(iso: string | null) {
  if (!iso) return "";
  const m = Math.round((Date.now() - Date.parse(iso.includes("T") ? iso : iso + "Z")) / 60000);
  return m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
}

export function DealCard({ deal, onChange }: { deal: Deal; onChange?: (d: Deal) => void }) {
  const [d, setD] = useState(deal);
  const [err, setErr] = useState("");
  const set = async (status: Deal["status"]) => {
    const res = await send<Deal>(`/api/deals/${d.id}`, jsonBody({ status }, "PATCH"));
    setErr(res.error);
    if (res.ok) { setD(res.data); onChange?.(res.data); }
  };
  if (d.status === "dismissed") return null;
  const cost = d.price + d.shipping;
  const tone = d.score >= 75 ? "bg-field text-white" : d.score >= 55 ? "bg-brand-100 text-brand-800" : "bg-zinc-100 text-zinc-700";

  return (
    <div className="card flex flex-col overflow-hidden">
      <div className="relative aspect-[16/10] bg-gradient-to-br from-zinc-100 to-zinc-200">
        {d.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.image} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-zinc-300"><div className="flex flex-col items-center gap-1"><Shirt className="h-10 w-10" strokeWidth={1.25} /><span className="text-xs text-zinc-400">{d.source === "demo" ? "Sample deal" : "No photo"}</span></div></div>
        )}
        <span className={`absolute top-3 left-3 rounded-lg px-2 py-1 text-xs font-semibold shadow-soft ${tone}`} title="Deal score out of 100">Score {d.score}/100</span>
        <span className="absolute top-3 right-3 rounded-lg bg-surface/95 px-2 py-1 text-xs font-medium text-zinc-700 shadow-soft">{ago(d.listed_at ?? d.found_at)}</span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="line-clamp-2 min-h-10 text-sm font-medium text-ink">{d.title}</div>
        <div className="mt-2 flex flex-wrap gap-1">{d.reasons.map((r) => <span key={r} title={REASON[r].help} className={`badge ${REASON[r].cls}`}>{REASON[r].label}</span>)}</div>
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-zinc-50 p-3 text-center">
          <div><div className="text-[11px] text-zinc-500">Buy</div><div className="text-sm font-semibold">£{cost.toFixed(2)}</div>{d.was_price != null && d.was_price > d.price && <div className="text-[11px] text-zinc-500">was <s>£{(d.was_price + d.shipping).toFixed(2)}</s></div>}</div>
          <div><div className="text-[11px] text-zinc-500">Resells</div><div className="text-sm font-semibold">£{d.est_resale.toFixed(0)}</div></div>
          <div><div className="text-[11px] text-zinc-500">Profit</div><div className="text-sm font-semibold text-brand-700">£{d.est_profit.toFixed(2)}</div></div>
        </div>
        <div className="mt-4 flex items-center gap-1.5">
          <a href={d.url} target="_blank" rel="noreferrer" className="btn-dark btn-sm min-w-0 flex-1 px-2"><ExternalLink className="h-3.5 w-3.5" /> View</a>
          {d.status === "saved" ? (
            <button onClick={() => set("new")} className="btn-ghost btn-sm w-8 px-0 text-brand-700" title="Remove from saved"><BookmarkCheck className="h-4 w-4" /></button>
          ) : d.status === "new" ? (
            <button onClick={() => set("saved")} className="btn-ghost btn-sm w-8 px-0" title="Save for later" aria-label="Save for later"><Bookmark className="h-4 w-4" /></button>
          ) : null}
          {d.status !== "bought" && <button onClick={() => set("bought")} className="btn-ghost btn-sm w-8 px-0" title="I bought it" aria-label="I bought it"><ShoppingBag className="h-4 w-4" /></button>}
          <button onClick={() => set("dismissed")} className="btn-ghost btn-sm w-8 px-0" title="Not interested" aria-label="Not interested"><X className="h-4 w-4" /></button>
        </div>
        {d.status === "bought" && <p className="mt-2 text-xs text-brand-700">Added to <a href="/profit" className="font-medium underline">your Profit page</a> at £{cost.toFixed(2)}. Mark it as sold there when it goes.</p>}
        {err && <p role="alert" className="mt-2 text-xs text-red-700">{err}</p>}
      </div>
    </div>
  );
}
