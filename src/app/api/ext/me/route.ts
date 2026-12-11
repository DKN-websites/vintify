import { listItems } from "@/lib/items";
import { sellConnected } from "@/lib/ebay";
import { withExt } from "../_shared";

export const runtime = "nodejs";
export const GET = withExt(async (_req, _ctx, user) => {
  const items = listItems();
  return Response.json({ ok: true, email: user.email, items: items.length, unsold: items.filter((i) => i.status !== "sold").length, ebayConnected: sellConnected() });
});
