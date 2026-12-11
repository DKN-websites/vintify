import { z } from "zod/v4";
import { matchSold } from "@/lib/extension";
import { extBody, platformSchema } from "../../_shared";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const entry = z.object({ title: z.string().max(300), url: z.string().max(1000).nullish(), id: z.string().max(200).nullish() });
  const [body, err] = await extBody(req, z.object({ platform: platformSchema, entries: z.array(entry).max(100) }));
  if (err) return err;
  return Response.json({ matches: matchSold(body.platform, body.entries) });
}
