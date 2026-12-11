import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, verifySession } from "./session";
import { activePlan, getUser, type User } from "./users";
import { runAs } from "./context";
import { NotReadyError } from "./mode";
import type { Plan } from "./plans";

function cookieFrom(req: Request) {
  const raw = req.headers.get("cookie") ?? "";
  const m = raw.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : null;
}

export async function userFromRequest(req: Request): Promise<User | null> {
  const id = await verifySession(cookieFrom(req));
  return id ? getUser(id) : null;
}

/** Unexpected errors become a JSON 500 (with the message only for "not switched on yet" errors). */
export async function safely(fn: () => Promise<Response> | Response): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof NotReadyError) return Response.json({ error: e.message }, { status: 503 });
    console.error("[vintify] request failed", e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

type Handler<C, R extends Request> = (req: R, ctx: C, user: User, plan: Plan | null) => Promise<Response> | Response;

/**
 * Wraps an API route: requires a signed-in user (401), and by default an active plan (402),
 * then runs the handler with that user in context.
 */
export function withUser<C = unknown, R extends Request = Request>(handler: Handler<C, R>, opts: { plan?: boolean } = {}) {
  const needPlan = opts.plan ?? true;
  return async (req: R, ctx: C) => {
    const user = await userFromRequest(req);
    if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
    const plan = activePlan(user);
    if (needPlan && !plan) return Response.json({ error: "Choose a plan to use Vintify.", billing: "/billing" }, { status: 402 });
    return runAs(user, () => safely(() => handler(req, ctx, user, plan)));
  };
}

/** For server components: the signed-in user, or a redirect to sign in / choose a plan. */
export async function pageUser(opts: { plan?: boolean } = {}): Promise<{ user: User; plan: Plan | null }> {
  const id = await verifySession((await cookies()).get(COOKIE)?.value);
  const user = id ? getUser(id) : null;
  if (!user) redirect("/login");
  const plan = activePlan(user);
  if ((opts.plan ?? true) && !plan) redirect("/billing");
  return { user, plan };
}

export async function optionalUser(): Promise<User | null> {
  const id = await verifySession((await cookies()).get(COOKIE)?.value);
  return id ? getUser(id) : null;
}

export { runAs };
