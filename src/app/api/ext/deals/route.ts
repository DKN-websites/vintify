import { z } from "zod/v4";
import { saveDeal } from "@/lib/extension";
import { extBody, listingSchema, platformSchema } from "../_shared";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const [body, err] = await extBody(req, z.object({ platform: platformSchema, listing: listingSchema }));
  if (err) return err;
  return Response.json(await saveDeal(body.platform, body.listing));
}
