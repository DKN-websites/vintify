import { nanoid } from "nanoid";
import { z } from "zod/v4";
import { scoreListings } from "@/lib/extension";
import { spendSearch } from "@/lib/allowance";
import { listingSchema, parseBody, platformSchema, withExt } from "../_shared";

export const runtime = "nodejs";
export const POST = withExt(async (req, _ctx, _user, plan) => {
  const [body, err] = await parseBody(req, z.object({ platform: platformSchema, listings: z.array(listingSchema).max(100) }));
  if (err) return err;
  const refused = spendSearch(plan, `score ${nanoid(6)}`); // each page scored is one search
  if (refused) return refused;
  return Response.json(await scoreListings(body.platform, body.listings));
});
