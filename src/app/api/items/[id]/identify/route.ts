import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { itemRefused, needsPro, rechargeItem, refundItem } from "@/lib/allowance";
import { identifyItem } from "@/lib/ai";
import { NotReadyError } from "@/lib/mode";
import { refundAiCall, spendAiCall, getItem, photoPaths, updateItem } from "@/lib/items";

export const runtime = "nodejs";
export const maxDuration = 300;

export const POST = withUser(async (_: Request, { params }: { params: Promise<{ id: string }> }, _user, plan) => {
  const refused = needsPro(plan, "Reading photos with AI");
  if (refused) return refused;
  const item = getItem((await params).id);
  if (!item) return NextResponse.json({ error: "We couldn't find that. It may have been deleted. Refresh the page." }, { status: 404 });
  const full = itemRefused(item.id, plan);
  if (full) return full;
  if (!spendAiCall(item.id)) return NextResponse.json({ error: "This item has reached its AI limit. Edit the details by hand, or add it again as a new item." }, { status: 429 });
  try {
    // Identify from the original photos so colour and flaws are judged on the unedited images
    const attributes = await identifyItem(photoPaths(item, "original"));
    rechargeItem(item.id);
    return NextResponse.json(updateItem(item.id, { attributes }));
  } catch (e) {
    refundAiCall(item.id);
    if (!item.attributes) refundItem(item.id);
    return NextResponse.json({ error: (e as Error).message }, { status: e instanceof NotReadyError ? 503 : 500 });
  }
});
