import { z } from "zod/v4";
import { isExtPlatform, userForExtKey, type ExtPlatform } from "@/lib/extension";
import { activePlan, type User } from "@/lib/users";
import { runAs } from "@/lib/context";
import { safely } from "@/lib/auth";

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

type Handler<C> = (req: Request, ctx: C, user: User) => Promise<Response> | Response;

/** Extension routes: the key identifies the user; they need an active plan. Runs as that user. */
export function withExt<C = unknown>(handler: Handler<C>) {
  return async (req: Request, ctx: C) => {
    const user = userForExtKey(req);
    if (!user) return Response.json({ error: "Extension key missing or out of date. Create a new one in Vintify → Settings." }, { status: 401 });
    if (!activePlan(user)) return Response.json({ error: "Your Vintify plan isn't active. Choose a plan in Vintify → Billing." }, { status: 402 });
    return runAs(user, () => safely(() => handler(req, ctx, user)));
  };
}

export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<[z.infer<T>, null] | [null, Response]> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return [null, Response.json({ error: "Bad request", issues: parsed.error.issues.slice(0, 3) }, { status: 400 })];
  return [parsed.data, null];
}

export function platformParam(req: Request): ExtPlatform | null {
  const p = new URL(req.url).searchParams.get("platform");
  return isExtPlatform(p) ? p : null;
}
