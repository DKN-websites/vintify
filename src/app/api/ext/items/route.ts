import { checkExtKey, itemsForSellPage } from "@/lib/extension";
import { platformParam } from "../_shared";

export const runtime = "nodejs";
export async function GET(req: Request) {
  const denied = checkExtKey(req);
  if (denied) return denied;
  const platform = platformParam(req);
  if (!platform) return Response.json({ error: "platform must be vinted or depop" }, { status: 400 });
  return Response.json({ items: itemsForSellPage(req, platform) });
}
