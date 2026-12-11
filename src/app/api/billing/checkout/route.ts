import { withUser } from "@/lib/auth";
import { startCheckout } from "@/lib/billing";
import { isPlanId } from "@/lib/plans";
import { absUrl } from "@/lib/url";

export const runtime = "nodejs";

export const POST = withUser(async (req: Request, _ctx, user) => {
  const { plan } = await req.json().catch(() => ({}));
  if (!isPlanId(plan)) return Response.json({ error: "Pick Base or Pro." }, { status: 400 });
  if (user.is_admin) return Response.json({ error: "You're the owner, so you already have Pro for free." }, { status: 400 });
  try {
    return Response.json(await startCheckout(user, plan, absUrl(req, "/").origin));
  } catch (e) {
    console.error("[vintify] checkout failed", e);
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}, { plan: false });
