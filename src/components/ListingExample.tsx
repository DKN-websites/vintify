"use client";
import { useRef, useState } from "react";

const EXAMPLES = [
  { id: "vinted", site: "Vinted", price: "£38", head: "Title", title: "Patagonia Synchilla fleece, purple, men's M", body: "Snap-neck fleece in purple. Very good condition, with light bobbling on the cuffs (see photo 4). Message me for measurements.", tags: "#patagonia #fleece #outdoor", note: "Short and friendly, up to 60 characters in the title" },
  { id: "ebay", site: "eBay", price: "£42", head: "Title", title: "Patagonia Synchilla Snap-T Fleece Mens Medium Purple Pullover Outdoor", body: "Brand: Patagonia. Size: men's M. Colour: purple. Condition: very good, light bobbling on both cuffs, shown in the photos.", tags: "", note: "Packed with the words buyers search for, up to 80 characters" },
  { id: "depop", site: "Depop", price: "£40", head: "First line", title: "Purple Patagonia fleece with the snap neck", body: "Boxy fit, men's M. Light bobbling on the cuffs, otherwise very good.", tags: "#patagonia #fleece #gorpcore #outdoor", note: "No title on Depop, so the first line does the work" },
] as const;
const BG = { vinted: "bg-vinted", ebay: "bg-ebay", depop: "bg-depop" };

/** The same fleece written up for each site, so the differences are easy to see. */
export function ListingExample() {
  const [on, setOn] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const e = EXAMPLES[on];
  const move = (d: number) => { const n = (on + d + EXAMPLES.length) % EXAMPLES.length; setOn(n); tabs.current[n]?.focus(); };
  return (
    <div>
      <div role="tablist" aria-label="Example listing for each site" className="flex items-end gap-1.5" onKeyDown={(ev) => { if (ev.key === "ArrowRight") move(1); if (ev.key === "ArrowLeft") move(-1); }}>
        {EXAMPLES.map((x, i) => (
          <button key={x.id} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`eg-${x.id}`} aria-controls="eg-panel" aria-selected={i === on} tabIndex={i === on ? 0 : -1} onClick={() => setOn(i)}
            className={`flex-1 rounded-t-xl px-4 text-sm font-semibold text-ticket-ink sm:flex-none sm:px-7 ${BG[x.id]} ${i === on ? "min-h-13" : "min-h-11 brightness-90 hover:brightness-95"}`}>{x.site}</button>
        ))}
      </div>
      <div role="tabpanel" id="eg-panel" aria-labelledby={`eg-${e.id}`} className={`rounded-b-2xl rounded-tr-2xl p-5 text-ticket-ink sm:min-h-72 sm:p-7 ${BG[e.id]}`}>
        <div className="flex items-start justify-between gap-5">
          <div className="min-w-0"><div className="text-sm">{e.head}</div><div className="mt-0.5 text-lg leading-snug font-semibold text-balance sm:text-xl">{e.title}</div></div>
          <div className="font-display text-3xl font-extrabold sm:text-4xl">{e.price}</div>
        </div>
        <p className="mt-4 max-w-[60ch] leading-relaxed">{e.body}</p>
        {e.tags && <p className="mt-3 font-medium">{e.tags}</p>}
        <p className="mt-5 border-t border-black/20 pt-3 text-sm">{e.note}.</p>
      </div>
    </div>
  );
}
