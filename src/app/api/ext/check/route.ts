import { z } from "zod/v4";
import { withExt, parseBody, platformSchema } from "../_shared";
import { runCheck, saveCheck } from "@/lib/check";
import { readablePhotos, TOO_BIG, UNREADABLE, uploadTooBig } from "@/lib/photo";
import { activePlan, countItemUse, itemsUsedThisMonth } from "@/lib/users";

export const runtime = "nodejs";
export const maxDuration = 120;

const schema = z.object({
  images: z.array(z.string().max(9_000_000)).min(1).max(8),   // base64 photos the extension read from the listing you're viewing
  price: z.number().nonnegative().max(100000).nullable(),
  postage: z.number().nonnegative().max(1000).default(0),
  platform: platformSchema,
  url: z.string().url().max(1000).optional(),
  // What the listing page shows, read by the extension from the page you're viewing.
  title: z.string().max(300).optional(),
  description: z.string().max(5000).optional(),
  details: z.string().max(2000).optional(),
});

/** Fakeometer + Worth it for the Vinted/Depop listing open in the browser. Same allowance as the web check. */
export const POST = withExt(async (req, _ctx, user) => {
  const plan = activePlan(user)!;
  if (itemsUsedThisMonth() >= plan.itemsPerMonth)
    return Response.json({ error: `You've used all ${plan.itemsPerMonth} items and checks on ${plan.name} this month.` }, { status: 402 });
  if (uploadTooBig(req)) return Response.json({ error: TOO_BIG }, { status: 413 });
  const [body, bad] = await parseBody(req, schema);
  if (bad) return bad;
  const images = await readablePhotos(body.images.map((b) => Buffer.from(b, "base64")));
  if (!images.length) return Response.json({ error: UNREADABLE }, { status: 400 });
  const input = { price: body.price, postage: body.postage, source: body.platform, listing: { title: body.title, description: body.description, details: body.details } };
  const result = await runCheck(images, input);
  countItemUse();
  const id = await saveCheck(images, { ...input, url: body.url }, result);
  return Response.json({ ...result, id });
});
