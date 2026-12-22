import { withUser } from "@/lib/auth";
import { startCheckout } from "@/lib/billing";
import { proOpen } from "@/lib/pro-sales";
import { absUrl } from "@/lib/url";

export const runtime = "nodejs";

export const POST = withUser(async (req: Request, _ctx, user) => {
  const { plan, agreed } = await req.json().catch(() => ({}));
  if (plan !== "pro") return Response.json({ error: "Pro is the only paid plan." }, { status: 400 });
  if (!proOpen()) return Response.json({ error: "New Pro sign-ups are paused while the AI is unavailable. Please check back soon." }, { status: 503 });
  if (agreed !== true) return Response.json({ error: "Tick the box to say we can start your plan today." }, { status: 400 });
  if (user.is_admin) return Response.json({ error: "You're the owner, so you already have Pro for free." }, { status: 400 });
  try {
    return Response.json(await startCheckout(user, plan, absUrl(req, "/").origin));
  } catch (e) {
    console.error("[vintify] checkout failed", e);
    return Response.json({ error: "We couldn't start the payment. You haven't been charged. Please try again in a minute." }, { status: 502 });
  }
});
