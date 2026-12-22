import Link from "next/link";
import { Suspense } from "react";
import { ExternalLink, Radar, Search, Shirt } from "lucide-react";
import { pageUser, runAs } from "@/lib/auth";
import { liveSearchHidden } from "@/lib/phone";
import { canSearch, outOfSearches } from "@/lib/allowance";
import type { Plan } from "@/lib/plans";
import { listItems } from "@/lib/items";
import { listDeals } from "@/lib/deals";
import { ebayEnabled } from "@/lib/pricing";
import { ItemCard } from "@/components/ItemCard";
import { DealCard } from "@/components/DealCard";
import { SearchBar } from "@/components/SearchBar";
import { LiveResults } from "@/components/LiveResults";
import { PAPER, PageHeader } from "@/components/ui";

export const metadata = { title: "Search" };

/** Each site's own search, for browsing it yourself (or when a site blocks the live search). */
const SITES = [
  { name: "Vinted", color: PAPER.vinted, url: (q: string) => `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(q)}&order=newest_first`, note: "Newest first" },
  { name: "eBay", color: PAPER.ebay, url: (q: string) => `https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(q)}&_sop=10`, note: "Newly listed" },
  { name: "eBay sold", color: PAPER.ebay, url: (q: string) => `https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`, note: "What it really sells for" },
];

const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (hay: string, q: string) => { const h = hay.toLowerCase(); return words(q).every((w) => h.includes(w)); };

function SearchInner({ q, phone, plan }: { q: string; phone: boolean; plan: Plan }) {
  const items = q ? listItems().filter((i) => {
    const a = i.attributes;
    const text = [a?.brand, a?.model_name, a?.item_type, a?.colour, a?.size, a?.material, a?.era, a?.category, ...(a?.style_keywords ?? []), ...(i.listings ?? []).map((l) => `${l.title} ${l.description}`)].join(" ");
    return matches(text, q);
  }) : [];
  const deals = q ? listDeals().filter((d) => matches(d.title, q)).slice(0, 6) : [];

  return (
    <div className="space-y-8">
      <PageHeader title={phone ? "Search your items" : "Search"} subtitle={phone ? "Find something in your stock. To search eBay and Vinted for deals, open Vintify on a computer." : "Search the marketplaces in one go, plus your own items and deals."} />
      <Suspense><SearchBar big autoFocus={!q} className="max-w-2xl" placeholder={phone ? "Search your items" : undefined} /></Suspense>

      {!q ? (
        <div className="card flex items-center gap-3 p-5 text-sm text-zinc-500"><Search className="h-4 w-4" /> Type a brand, item or style, like “Ralph Lauren knit” or “Nike tech fleece”.</div>
      ) : (
        <>
          {!phone && (canSearch(plan, q) ? <LiveResults key={q} q={q} counted={plan.searches != null} /> : (
            <div className="card flex flex-wrap items-center gap-4 p-5">
              <p className="min-w-0 flex-1 basis-64 text-zinc-700">{outOfSearches(plan)}</p>
              <Link href="/billing" className="btn-primary">See plans</Link>
            </div>
          ))}

          {!phone && <section className="space-y-3">
            <h2 className="text-lg font-semibold text-ink">Open the sites yourself</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {SITES.map((s) => (
                <a key={s.name} href={s.url(q)} target="_blank" rel="noreferrer" className="card group flex items-center gap-3 p-4 transition hover:shadow-lift">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ticket-ink ${s.color}`}><ExternalLink className="h-4.5 w-4.5" /></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold text-ink">{s.name}</span><span className="block truncate text-xs text-zinc-500">{s.note}</span></span>
                </a>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <Radar className="h-5 w-5 shrink-0" />
              <span className="min-w-0 flex-1">Want Vintify to keep checking eBay and Vinted for cheap “{q}” and alert you?{plan.scanMinutes == null && " That’s part of Pro."}{!ebayEnabled() && " (Starts working once eBay is connected.)"}</span>
              <Link href={plan.scanMinutes == null ? "/billing" : `/deals?q=${encodeURIComponent(q)}`} className="btn-primary btn-sm">{plan.scanMinutes == null ? "See plans" : "Watch this search"}</Link>
            </div>
          </section>}

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-ink">Your items <span className="text-sm font-normal text-zinc-500">{items.length}</span></h2>
            {items.length ? (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{items.map((i) => <ItemCard key={i.id} item={i} />)}</div>
            ) : <div className="card flex items-center gap-3 p-5 text-sm text-zinc-500"><Shirt className="h-4 w-4" /> None of your items match “{q}”.</div>}
          </section>

          {deals.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-ink">Deals found <span className="text-sm font-normal text-zinc-500">{deals.length}</span></h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{deals.map((d) => <DealCard key={d.id} deal={d} />)}</div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user, plan } = await pageUser();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const phone = await liveSearchHidden();
  return runAs(user, () => SearchInner({ q, phone, plan }));
}
