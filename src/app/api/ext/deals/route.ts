import { z } from "zod/v4";
import { saveDeal } from "@/lib/extension";
import { listingSchema, parseBody, platformSchema, withExt } from "../_shared";

export const runtime = "nodejs";
export const POST = withExt(async (req) => {
  const [body, err] = await parseBody(req, z.object({ platform: platformSchema, listing: listingSchema }));
  if (err) return err;
  return Response.json(await saveDeal(body.platform, body.listing));
});
