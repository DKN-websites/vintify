import { z } from "zod/v4";
import { saveStatsFromPage } from "@/lib/listing-helper";
import { parseBody, platformSchema, withExt } from "../_shared";

export const runtime = "nodejs";

const count = z.number().int().min(0).max(1_000_000).nullable();

/** Views and likes the extension read from the seller's own listing page (the page they have open). */
export const POST = withExt(async (req) => {
  const [body, err] = await parseBody(req, z.object({ platform: platformSchema, url: z.string().url().max(1000), views: count, likes: count }));
  if (err) return err;
  if (body.views == null && body.likes == null) return Response.json({ error: "Couldn't see any views or likes on this page." }, { status: 400 });
  const r = saveStatsFromPage(body.platform, body.url, body.views, body.likes);
  if (!r) return Response.json({ error: "This listing isn't linked to a Vintify item yet. In Vintify, open the item, paste this listing's link and press It's up for sale." }, { status: 404 });
  return Response.json({ ok: true, ...r });
});
