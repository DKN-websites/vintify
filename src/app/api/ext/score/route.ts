import { z } from "zod/v4";
import { scoreListings } from "@/lib/extension";
import { listingSchema, parseBody, platformSchema, withExt } from "../_shared";

export const runtime = "nodejs";
export const POST = withExt(async (req) => {
  const [body, err] = await parseBody(req, z.object({ platform: platformSchema, listings: z.array(listingSchema).max(100) }));
  if (err) return err;
  return Response.json(await scoreListings(body.platform, body.listings));
});
