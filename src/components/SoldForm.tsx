"use client";
import { useState } from "react";
import { PLATFORM_RULES } from "@/lib/platforms";
import type { Platform } from "@/lib/types";

/** Reads an amount someone typed: "12,50" and "£12.50" both work. Null when it's empty, NaN when it isn't an amount. */
export function amount(s: string): number | null {
  const t = s.trim().replace(/^£\s*/, "").replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return n >= 0 && n < 100_000 ? n : NaN;
}

/** Where it sold and for how much. Asked every time, because marking it sold also flags the other sites. */
export function SoldForm({ sites, paid, busy, onSave, onCancel }: {
  sites: { platform: Platform; price: number | null }[]; paid: number | null; busy: boolean;
  onSave: (p: Platform, price: number | null, paid: number | null) => void; onCancel: () => void;
}) {
  const [platform, setPlatform] = useState(sites[0].platform);
  const [price, setPrice] = useState(sites[0].price ? String(sites[0].price) : "");
  const [cost, setCost] = useState(paid != null ? String(paid) : "");
  const value = amount(price), spent = amount(cost);
  const badPrice = Number.isNaN(value), badCost = Number.isNaN(spent);
  return (
    <form className="mt-3 rounded-xl bg-zinc-50 p-3" onSubmit={(e) => { e.preventDefault(); if (!badPrice && !badCost) onSave(platform, value, spent); }}>
      <div className="flex flex-wrap items-end gap-2">
        {sites.length > 1 && (
          <label className="block"><span className="label mb-1 block">Sold on</span>
            <select className="input" value={platform} onChange={(e) => { const s = sites.find((x) => x.platform === e.target.value)!; setPlatform(s.platform); setPrice(s.price ? String(s.price) : ""); }}>
              {sites.map((s) => <option key={s.platform} value={s.platform}>{PLATFORM_RULES[s.platform].name}</option>)}
            </select>
          </label>
        )}
        <label className="block"><span className="label mb-1 block">Sold for £</span><input className="input w-24" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={badPrice} /></label>
        <label className="block"><span className="label mb-1 block">You paid £</span><input className="input w-24" inputMode="decimal" placeholder="Optional" value={cost} onChange={(e) => setCost(e.target.value)} aria-invalid={badCost} /></label>
        <button className="btn-primary" disabled={busy || badPrice || badCost}>Mark sold</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
      {badPrice || badCost ? <p role="alert" className="mt-2 text-sm text-red-700">Type amounts as numbers, like 12.50.</p>
        : <p className="mt-2 text-xs text-zinc-600">Add what you paid and your real profit shows on the Profit page. Put 0 if it was already yours.</p>}
    </form>
  );
}
