import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { needsPro } from "@/lib/allowance";
import { identifyItem } from "@/lib/ai";
import { refundAiCall, spendAiCall, getItem, photoPaths, updateItem } from "@/lib/items";

export const runtime = "nodejs";
export const maxDuration = 300;

export const POST = withUser(async (_: Request, { params }: { params: Promise<{ id: string }> }, _user, plan) => {
  const refused = needsPro(plan, "Reading photos with AI");
  if (refused) return refused;
  const item = getItem((await params).id);
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!spendAiCall(item.id)) return NextResponse.json({ error: "This item has reached its AI limit. Edit the details by hand, or add it again as a new item." }, { status: 429 });
  try {
    // Identify from the original photos so colour and flaws are judged on the unedited images
    const attributes = await identifyItem(photoPaths(item, "original"));
    return NextResponse.json(updateItem(item.id, { attributes }));
  } catch (e) {
    refundAiCall(item.id);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
});
