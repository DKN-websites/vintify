import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { refundSearch, spendSearch } from "@/lib/allowance";
import { listDeals } from "@/lib/deals";
import { quickFake, searchMarkets, worthOutOf10, type MarketResult, type MarketSite } from "@/lib/market-search";

export const runtime = "nodejs";
export const maxDuration = 30;

const recent = new Map<string, number[]>();
const PER_MINUTE = 12;

/** Live search for the Search page. */
export const GET = withUser(async (req: Request, _ctx, user, plan) => {
  const p = new URL(req.url).searchParams;
  const q = (p.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ error: "Type at least 2 letters." }, { status: 400 });
  const max = Number(p.get("max"));
  const sites = (p.get("sites") ?? "").split(",").filter((s): s is MarketSite => s === "ebay" || s === "vinted" || s === "depop");

  const now = Date.now();
  const mine = (recent.get(user.id) ?? []).filter((t) => now - t < 60_000);
  if (mine.length >= PER_MINUTE) return NextResponse.json({ error: "That's a lot of searches. Wait a minute and try again." }, { status: 429 });
  recent.set(user.id, [...mine, now]);
  const refused = spendSearch(plan, q);
  if (refused) return refused;

  const maxPrice = max > 0 ? max : null;
  const found = await searchMarkets(q, { maxPrice, sites: sites.length ? sites : undefined });

  // Vinted blocks server searches, so also show what this user's own browser extension
  // already found there for a matching search (saved to their Deals by auto-search or Score deals).
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const have = new Set(found.results.map((r) => r.id));
  const fromExt: MarketResult[] = listDeals("active")
    .filter((d) => d.source === "vinted" && !have.has(d.external_id) && words.every((w) => d.title.toLowerCase().includes(w)) && (!maxPrice || d.price <= maxPrice))
    .slice(0, 40)
    .map((d) => {
      const raw = { title: d.title, brand: null, price: d.price, shipping: d.shipping, buyer_fee: 0 };
      const fake = quickFake(raw, d.est_resale, q);
      return {
        ...raw, site: d.source as MarketSite, id: d.external_id, currency: d.currency, url: d.url, image: d.image, size: null, listed_at: d.listed_at ?? d.found_at,
        est_resale: d.est_resale, est_profit: d.est_profit, score: d.score, reasons: d.reasons, worth: worthOutOf10(d.score, d.est_profit, d.est_resale, fake), fake, from_extension: true,
      };
    });
  const sources = found.sources.map((s) => {
    const n = fromExt.filter((r) => r.site === s.site).length;
    return n ? { ...s, count: s.count + n } : s;
  });
  const results = [...found.results, ...fromExt].sort((a, b) => (b.worth ?? -1) - (a.worth ?? -1) || b.score - a.score);
  if (!sources.some((s) => s.ok || s.count)) refundSearch(q);
  return NextResponse.json({ ...found, results, sources });
});
