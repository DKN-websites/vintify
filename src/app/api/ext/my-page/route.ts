import { z } from "zod/v4";
import { savePage } from "@/lib/selling-board";
import { listingSchema, parseBody, platformSchema, withExt } from "../_shared";

export const runtime = "nodejs";

const HOSTS = { vinted: /^www\.vinted\.(co\.uk|com|ie)$/, depop: /^www\.depop\.com$/ };
const onSite = (platform: "vinted" | "depop", url: string) => { const u = new URL(url); return u.protocol === "https:" && HOSTS[platform].test(u.hostname); };

const count = z.number().int().min(0).max(1_000_000).nullish();

/** The listings on the seller's own Vinted or Depop page, read by the extension in their browser. */
export const POST = withExt(async (req) => {
  const [body, err] = await parseBody(req, z.object({
    platform: platformSchema, url: z.string().url().max(1000), complete: z.boolean(),
    listings: z.array(listingSchema.extend({ sold: z.boolean(), views: count, likes: count })).max(500),
  }));
  if (err) return err;
  if (!body.listings.length) return Response.json({ error: "No listings found on this page." }, { status: 400 });
  if (!onSite(body.platform, body.url) || body.listings.some((l) => !onSite(body.platform, l.url))) return Response.json({ error: "That isn't a Vinted or Depop page." }, { status: 400 });
  const listings = body.listings.map((l) => ({ ...l, title: l.title.trim() || "Untitled listing", image: l.image?.startsWith("https://") ? l.image : null }));
  return Response.json({ ok: true, ...savePage(body.platform, body.url, listings, body.complete) });
});
