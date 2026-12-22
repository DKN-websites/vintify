import { withUser } from "@/lib/auth";
import { CancelError, cancelPlan } from "@/lib/billing";

export const runtime = "nodejs";

/** Cancels the signed-in customer's plan: at the end of the month, or (first 14 days) now with a refund. */
export const POST = withUser(async (req: Request, _ctx, user) => {
  const { stopNow } = await req.json().catch(() => ({}));
  try {
    return Response.json(await cancelPlan(user, stopNow === true));
  } catch (e) {
    if (e instanceof CancelError) return Response.json({ error: e.message }, { status: 400 });
    console.error("[vintify] cancel failed", e);
    return Response.json({ error: "We couldn't cancel your plan just now. Please try again in a few minutes." }, { status: 502 });
  }
});
