import { z } from "zod/v4";
import { withExt, parseBody, platformSchema } from "../_shared";
import { runCheck } from "@/lib/check";
import { activePlan, countItemUse, itemsUsedThisMonth } from "@/lib/users";

export const runtime = "nodejs";
export const maxDuration = 120;

const schema = z.object({
  images: z.array(z.string().max(9_000_000)).min(1).max(8),   // base64 photos the extension read from the listing you're viewing
  price: z.number().nonnegative().max(100000).nullable(),
  postage: z.number().nonnegative().max(1000).default(0),
  platform: platformSchema,
  url: z.string().url().max(1000).optional(),
});

/** Fakeometer + Worth it for the Vinted/Depop listing open in the browser. Same allowance as the web check. */
export const POST = withExt(async (req, _ctx, user) => {
  const plan = activePlan(user)!;
  if (itemsUsedThisMonth() >= plan.itemsPerMonth)
    return Response.json({ error: `You've used all ${plan.itemsPerMonth} items and checks on ${plan.name} this month.` }, { status: 402 });
  const [body, bad] = await parseBody(req, schema);
  if (bad) return bad;
  const images = body.images.map((b) => Buffer.from(b, "base64")).filter((b) => b.length > 0);
  const result = await runCheck(images, { price: body.price, postage: body.postage, source: body.platform });
  countItemUse();
  return Response.json(result);
});
