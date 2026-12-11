import { z } from "zod/v4";
import { scoreListings } from "@/lib/extension";
import { extBody, listingSchema, platformSchema } from "../_shared";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const [body, err] = await extBody(req, z.object({ platform: platformSchema, listings: z.array(listingSchema).max(100) }));
  if (err) return err;
  return Response.json(await scoreListings(body.platform, body.listings));
}
