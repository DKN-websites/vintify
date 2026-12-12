import { z } from "zod/v4";
import { autoSearchResults } from "@/lib/extension";
import { listingSchema, parseBody, platformSchema, withExt } from "../_shared";

export const runtime = "nodejs";
export const POST = withExt(async (req) => {
  const [body, err] = await parseBody(req, z.object({ platform: platformSchema, watch_id: z.string().min(1).max(40), listings: z.array(listingSchema).max(100) }));
  if (err) return err;
  return Response.json(await autoSearchResults(body.platform, body.watch_id, body.listings));
});
