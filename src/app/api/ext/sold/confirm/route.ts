import { z } from "zod/v4";
import { confirmSold } from "@/lib/extension";
import { extBody, platformSchema } from "../../_shared";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const [body, err] = await extBody(req, z.object({ platform: platformSchema, ids: z.array(z.string().max(40)).max(50) }));
  if (err) return err;
  return Response.json({ done: await confirmSold(body.platform, body.ids) });
}
