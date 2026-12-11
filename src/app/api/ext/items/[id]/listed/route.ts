import { z } from "zod/v4";
import { markListed } from "@/lib/extension";
import { parseBody, platformSchema, withExt } from "../../../_shared";

export const runtime = "nodejs";
export const POST = withExt<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const [body, err] = await parseBody(req, z.object({ platform: platformSchema, url: z.string().url().max(1000).nullish() }));
  if (err) return err;
  try {
    const item = markListed((await params).id, body.platform, body.url);
    return Response.json({ ok: true, status: item.status });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 });
  }
});
