import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, issuedAt, verifySession } from "./session";
import { activePlan, getUser, type User } from "./users";
import { runAs } from "./context";
import { NotReadyError } from "./mode";
import type { Plan } from "./plans";

function cookieFrom(req: Request) {
  const raw = req.headers.get("cookie") ?? "";
  const m = raw.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : null;
}

async function userFor(cookie: string | null | undefined): Promise<User | null> {
  const id = await verifySession(cookie);
  const user = id ? getUser(id) : null;
  return user && issuedAt(cookie!) >= user.password_changed_at ? user : null;
}

export const userFromRequest = (req: Request) => userFor(cookieFrom(req));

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

type Handler<C, R extends Request> = (req: R, ctx: C, user: User, plan: Plan) => Promise<Response> | Response;

/**
 * Wraps an API route: requires a signed-in user (401), then runs the handler with that
 * user in context. Limits for their plan are in allowance.ts.
 */
export function withUser<C = unknown, R extends Request = Request>(handler: Handler<C, R>) {
  return async (req: R, ctx: C) => {
    const user = await userFromRequest(req);
    if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
    return runAs(user, () => safely(() => handler(req, ctx, user, activePlan(user))));
  };
}

/** For server components: the signed-in user, or a redirect to sign in. */
export async function pageUser(): Promise<{ user: User; plan: Plan }> {
  const user = await userFor((await cookies()).get(COOKIE)?.value);
  if (!user) redirect("/login");
  return { user, plan: activePlan(user) };
}

export async function optionalUser(): Promise<User | null> {
  return userFor((await cookies()).get(COOKIE)?.value);
}

export { runAs };
