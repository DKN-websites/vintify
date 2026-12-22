import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { needsPro } from "@/lib/allowance";
import { priceItem } from "@/lib/pricing";
import { getItem, updateItem } from "@/lib/items";

export const runtime = "nodejs";

export const POST = withUser(async (_: Request, { params }: { params: Promise<{ id: string }> }, _user, plan) => {
  const refused = needsPro(plan, "Pricing an item");
  if (refused) return refused;
  const item = getItem((await params).id);
  if (!item?.attributes) return NextResponse.json({ error: "Fill in the item details first, then try again." }, { status: 400 });
  try {
    const pricing = await priceItem(item.attributes);
    return NextResponse.json(updateItem(item.id, { pricing }));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
});
