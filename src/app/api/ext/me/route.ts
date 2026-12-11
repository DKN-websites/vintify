import { checkExtKey } from "@/lib/extension";
import { listItems } from "@/lib/items";
import { sellConnected } from "@/lib/ebay";

export const runtime = "nodejs";
export async function GET(req: Request) {
  const denied = checkExtKey(req);
  if (denied) return denied;
  const items = listItems();
  return Response.json({ ok: true, items: items.length, unsold: items.filter((i) => i.status !== "sold").length, ebayConnected: sellConnected() });
}
