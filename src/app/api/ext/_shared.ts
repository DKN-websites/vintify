import { z } from "zod/v4";
import { checkExtKey, isExtPlatform, type ExtPlatform } from "@/lib/extension";

export const platformSchema = z.enum(["vinted", "depop"]);
export const listingSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().max(300),
  price: z.number().nonnegative().max(100000),
  url: z.string().url().max(1000),
  image: z.string().max(2000).nullish(),
  brand: z.string().max(100).nullish(),
  size: z.string().max(50).nullish(),
});

/** Checks the key and parses the JSON body. Returns [data] or [null, errorResponse]. */
export async function extBody<T extends z.ZodType>(req: Request, schema: T): Promise<[z.infer<T>, null] | [null, Response]> {
  const denied = checkExtKey(req);
  if (denied) return [null, denied];
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return [null, Response.json({ error: "Bad request", issues: parsed.error.issues.slice(0, 3) }, { status: 400 })];
  return [parsed.data, null];
}

export function platformParam(req: Request): ExtPlatform | null {
  const p = new URL(req.url).searchParams.get("platform");
  return isExtPlatform(p) ? p : null;
}
