import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { needsPro } from "@/lib/allowance";
import { writeListings } from "@/lib/ai";
import { refundAiCall, spendAiCall, getItem, updateItem } from "@/lib/items";
import { PLATFORMS, type Platform } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

export const POST = withUser(async (req: Request, { params }: { params: Promise<{ id: string }> }, _user, plan) => {
  const refused = needsPro(plan, "Writing listings");
  if (refused) return refused;
  const item = getItem((await params).id);
  if (!item?.attributes) return NextResponse.json({ error: "Identify the item first." }, { status: 400 });
  if (!spendAiCall(item.id)) return NextResponse.json({ error: "This item has reached its AI limit. Edit the details by hand, or add it again as a new item." }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const platforms = (Array.isArray(body.platforms) ? body.platforms : PLATFORMS).filter((p: string): p is Platform =>
    (PLATFORMS as readonly string[]).includes(p)
  );
  try {
    const listings = await writeListings(item.attributes, item.pricing, platforms);
    return NextResponse.json(updateItem(item.id, { listings, status: item.status === "draft" ? "ready" : item.status }));
  } catch (e) {
    refundAiCall(item.id);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
});
