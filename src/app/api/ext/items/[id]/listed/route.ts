import { z } from "zod/v4";
import { markListed } from "@/lib/extension";
import { extBody, platformSchema } from "../../../_shared";

export const runtime = "nodejs";
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const [body, err] = await extBody(req, z.object({ platform: platformSchema, url: z.string().url().max(1000).nullish() }));
  if (err) return err;
  try {
    const item = markListed((await params).id, body.platform, body.url);
    return Response.json({ ok: true, status: item.status });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 });
  }
}
