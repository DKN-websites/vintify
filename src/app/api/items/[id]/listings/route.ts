import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { itemRefused, needsPro, rechargeItem, refundItem } from "@/lib/allowance";
import { starterListings, writeListings } from "@/lib/ai";
import { NotReadyError } from "@/lib/mode";
import { refundAiCall, spendAiCall, getItem, updateItem } from "@/lib/items";
import { PLATFORMS, type Platform } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

export const POST = withUser(async (req: Request, { params }: { params: Promise<{ id: string }> }, _user, plan) => {
  const refused = needsPro(plan, "Writing listings");
  if (refused) return refused;
  const item = getItem((await params).id);
  if (!item?.attributes) return NextResponse.json({ error: "Fill in the item details first, then try again." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const platforms = (Array.isArray(body.platforms) ? body.platforms : PLATFORMS).filter((p: string): p is Platform =>
    (PLATFORMS as readonly string[]).includes(p)
  );
  // Written by the seller: fill in a plain starting point from the item's details, without the AI.
  if (body.manual === true) {
    if (item.listings) return NextResponse.json({ error: "This item already has listings. Edit them below." }, { status: 409 });
    return NextResponse.json(updateItem(item.id, { listings: starterListings(item.attributes, item.pricing, platforms), status: item.status === "draft" ? "ready" : item.status }));
  }
  const full = itemRefused(item.id, plan);
  if (full) return full;
  if (!spendAiCall(item.id)) return NextResponse.json({ error: "This item has reached its AI limit. Edit the details by hand, or add it again as a new item." }, { status: 429 });
  try {
    const listings = await writeListings(item.attributes, item.pricing, platforms);
    rechargeItem(item.id);
    return NextResponse.json(updateItem(item.id, { listings, status: item.status === "draft" ? "ready" : item.status }));
  } catch (e) {
    refundAiCall(item.id);
    if (!item.listings) refundItem(item.id);
    return NextResponse.json({ error: (e as Error).message }, { status: e instanceof NotReadyError ? 503 : 500 });
  }
});
