import { z } from "zod/v4";
import { matchSold } from "@/lib/extension";
import { parseBody, platformSchema, withExt } from "../../_shared";

export const runtime = "nodejs";
export const POST = withExt(async (req) => {
  const entry = z.object({ title: z.string().max(300), url: z.string().max(1000).nullish(), id: z.string().max(200).nullish() });
  const [body, err] = await parseBody(req, z.object({ platform: platformSchema, entries: z.array(entry).max(100) }));
  if (err) return err;
  return Response.json({ matches: matchSold(body.platform, body.entries) });
});
