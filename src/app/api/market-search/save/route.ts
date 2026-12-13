import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { withUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { uid } from "@/lib/context";
import { insertDeal } from "@/lib/deals";

export const runtime = "nodejs";

const body = z.object({
  site: z.enum(["ebay", "vinted", "depop"]), id: z.string().min(3).max(80), title: z.string().min(1).max(200),
  price: z.number().min(0).max(100000), shipping: z.number().min(0).max(1000), buyer_fee: z.number().min(0).max(1000), currency: z.string().max(5),
  url: z.url().max(500).refine((u) => u.startsWith("https://")), image: z.url().max(500).nullable(), listed_at: z.string().max(40).nullable(),
  est_resale: z.number().min(0).max(100000), est_profit: z.number().min(-100000).max(100000), score: z.number().min(0).max(100),
  reasons: z.array(z.enum(["underpriced", "misspelt", "poor_listing", "new"])).max(4),
});

/** Saves one live search result to Saved deals. */
export const POST = withUser(async (req: Request) => {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That listing couldn't be saved." }, { status: 400 });
  const r = parsed.data;
  insertDeal({
    watch_id: null, source: r.site, external_id: r.id, title: r.title, price: r.price, shipping: r.shipping + r.buyer_fee, currency: r.currency,
    url: r.url, image: r.image, est_resale: r.est_resale, est_profit: r.est_profit, score: Math.round(r.score), reasons: r.reasons, listed_at: r.listed_at,
  });
  db.prepare("UPDATE deals SET status = 'saved' WHERE external_id = ? AND user_id = ?").run(r.id, uid());
  return NextResponse.json({ saved: true });
});
