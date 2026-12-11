import { withUser } from "@/lib/auth";
import { portalUrl } from "@/lib/billing";
import { absUrl } from "@/lib/url";

export const runtime = "nodejs";

export const POST = withUser(async (req: Request, _ctx, user) => {
  try {
    return Response.json({ url: await portalUrl(user, absUrl(req, "/").origin) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}, { plan: false });
