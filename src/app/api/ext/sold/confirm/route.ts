import { z } from "zod/v4";
import { confirmSold } from "@/lib/extension";
import { parseBody, platformSchema, withExt } from "../../_shared";

export const runtime = "nodejs";
export const POST = withExt(async (req) => {
  const [body, err] = await parseBody(req, z.object({ platform: platformSchema, ids: z.array(z.string().max(40)).max(50) }));
  if (err) return err;
  return Response.json({ done: await confirmSold(body.platform, body.ids) });
});
