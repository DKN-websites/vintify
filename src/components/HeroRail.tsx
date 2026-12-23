"use client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Garment, type GarmentKind } from "./Garments";

const TICKETS = [
  { id: "vinted", site: "Vinted", price: "£38" },
  { id: "ebay", site: "eBay", price: "£42" },
  { id: "depop", site: "Depop", price: "£40" },
] as const;
type Id = (typeof TICKETS)[number]["id"];

/** While Pro is closed, the tickets show what the free profit tracker does instead. */
const TRACKED = [
  { id: "depop", label: "You paid", price: "£9" },
  { id: "ebay", label: "It sold for", price: "£38" },
  { id: "vinted", label: "You made", price: "£29" },
] as const;

/** The rest of the rail. Fewer show on narrow screens. */
const LEFT: [GarmentKind, string][] = [["jeans", "hidden xl:block"], ["jacket", "hidden md:block"]];
const RIGHT: [GarmentKind, string][] = [["jumper", "hidden lg:block"], ["rugby", "hidden xl:block"]];

/**
 * The promise, shown working: one fleece, three price tickets. Press one to sell it there and the other
 * two tell you to take them down. It's an example; nothing is saved.
 */
export function HeroRail({ tracker = false }: { tracker?: boolean }) {
  const [sold, setSold] = useState<Id | null>(null);
  const soldOn = TICKETS.find((t) => t.id === sold)?.site;
  const others = TICKETS.filter((t) => t.id !== sold).map((t) => t.site).join(" and ");

  return (
    <div className="relative">
      <div className="absolute inset-x-0 top-0 h-2.5 bg-[linear-gradient(#f4f7f8,#aab6bb_55%,#78868c)]" aria-hidden="true" />
      <div className="relative mx-auto flex max-w-[88rem] items-start justify-center gap-2 px-4 sm:px-6 lg:gap-0">
        {LEFT.map(([k, c]) => <Hung key={k} kind={k} className={c} />)}

        <div className="relative flex w-full max-w-xl shrink-0 items-start justify-center sm:w-auto sm:max-w-none">
          <div className="hang w-[48%] max-w-72 sm:w-72 lg:w-76"><Garment kind="fleece" label="A purple fleece on a hanger" className="w-full" /></div>
          <div className="relative -ml-3 flex w-[52%] flex-col gap-2.5 pt-14 sm:w-56 sm:gap-3 sm:pt-16">
            <svg viewBox="0 0 60 220" className="pointer-events-none absolute top-12 -left-9 h-[calc(100%-3rem)] w-12 overflow-visible" preserveAspectRatio="none" aria-hidden="true">
              <path d="M2 30Q30 10 56 32M2 30Q22 70 56 104M2 30Q10 120 56 178" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </svg>
            {tracker ? TRACKED.map((t) => (
              <span key={t.id} data-state={t.label === "You made" ? "sold" : "up"} className={`ticket ticket-${t.id}`}><span className="text-sm font-semibold">{t.label}</span><span className="font-display text-3xl font-extrabold tabular-nums sm:text-4xl">{t.price}</span></span>
            )) : TICKETS.map((t) => {
              const state = !sold ? "up" : sold === t.id ? "sold" : "down";
              return (
                <button key={t.id} type="button" onClick={() => setSold(t.id)} disabled={!!sold} data-state={state}
                  aria-label={state === "up" ? `Sell it on ${t.site} for ${t.price}` : `${t.site}: ${state === "sold" ? "sold" : "take it down"}`}
                  className={`ticket ticket-${t.id} group`}>
                  <span className="min-w-0 text-left">
                    <span className="block text-sm font-semibold">{t.site}</span>
                    <span className="block text-xs">{state === "up" ? "Tap to sell it" : state === "sold" ? "Sold here" : "Take it down"}</span>
                  </span>
                  <span className={`font-display text-3xl font-extrabold tabular-nums sm:text-4xl ${state === "down" ? "line-through decoration-2" : ""}`}>{t.price}</span>
                </button>
              );
            })}
          </div>
        </div>

        {RIGHT.map(([k, c]) => <Hung key={k} kind={k} className={c} />)}
      </div>

      <div className="mx-auto flex min-h-14 max-w-2xl flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 pt-3 text-center text-[0.95rem] text-white">
        <p aria-live="polite">{sold ? <><b>Sold on {soldOn}.</b> Vintify tells you to take it off {others}.</> : tracker ? "An example of the free profit tracker." : "Example item. Tap a ticket to see what happens when it sells."}</p>
        {sold && <button type="button" onClick={() => setSold(null)} className="inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4"><RotateCcw className="h-4 w-4" /> Put it back</button>}
      </div>
    </div>
  );
}

const Hung = ({ kind, className }: { kind: GarmentKind; className: string }) => (
  <div className={`hang w-60 shrink ${className}`}><Garment kind={kind} className="w-full" /></div>
);
