import { itemsForSellPage } from "@/lib/extension";
import { platformParam, withExt } from "../_shared";

export const runtime = "nodejs";
export const GET = withExt(async (req) => {
  const platform = platformParam(req);
  if (!platform) return Response.json({ error: "platform must be vinted or depop" }, { status: 400 });
  return Response.json({ items: itemsForSellPage(req, platform) });
});
