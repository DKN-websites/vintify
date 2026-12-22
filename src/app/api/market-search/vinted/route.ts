import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { withUser } from "@/lib/auth";
import { spendSearch } from "@/lib/allowance";
import { scoreVintedListings } from "@/lib/market-search";

export const runtime = "nodejs";

const listing = z.object({
  id: z.string().regex(/^\d{1,20}$/),
  title: z.string().min(1).max(300),
  price: z.number().positive().max(100000),
  url: z.url().max(500).refine((u) => /^https:\/\/www\.vinted\.(co\.uk|com|ie)\//.test(u)),
  image: z.string().max(2000).nullish(),
  brand: z.string().max(100).nullish(),
  size: z.string().max(50).nullish(),
});
const body = z.object({ q: z.string().trim().min(2).max(100), max: z.number().positive().nullish(), listings: z.array(z.unknown()).max(100) });

/** Scores the Vinted listings the user's own extension just read. The server never contacts Vinted. */
export const POST = withUser(async (req: Request, _ctx, _user, plan) => {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Couldn't read the Vinted results." }, { status: 400 });
  const { q, max, listings } = parsed.data;
  const refused = spendSearch(plan, q); // the same search as the eBay half, so it only counts once
  if (refused) return refused;
  // One odd card shouldn't lose the rest.
  const good = listings.flatMap((l) => { const r = listing.safeParse(l); return r.success ? [r.data] : []; });
  return NextResponse.json({ results: await scoreVintedListings(q, good, max) });
});
