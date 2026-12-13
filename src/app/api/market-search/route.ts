import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { searchMarkets, type MarketSite } from "@/lib/market-search";

export const runtime = "nodejs";
export const maxDuration = 30;

const recent = new Map<string, number[]>();
const PER_MINUTE = 12;

/** Live search across eBay, Vinted and Depop for the Search page (works on phones, no extension needed). */
export const GET = withUser(async (req: Request, _ctx, user) => {
  const p = new URL(req.url).searchParams;
  const q = (p.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ error: "Type at least 2 letters." }, { status: 400 });
  const max = Number(p.get("max"));
  const sites = (p.get("sites") ?? "").split(",").filter((s): s is MarketSite => s === "ebay" || s === "vinted" || s === "depop");

  const now = Date.now();
  const mine = (recent.get(user.id) ?? []).filter((t) => now - t < 60_000);
  if (mine.length >= PER_MINUTE) return NextResponse.json({ error: "That's a lot of searches. Wait a minute and try again." }, { status: 429 });
  recent.set(user.id, [...mine, now]);

  return NextResponse.json(await searchMarkets(q, { maxPrice: max > 0 ? max : null, sites: sites.length ? sites : undefined }));
});
