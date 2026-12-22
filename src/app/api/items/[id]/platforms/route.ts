import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { setPlatformStatus } from "@/lib/items";
import { autoEndEbay } from "@/lib/ebay-sync";
import { PLATFORMS, type Platform } from "@/lib/types";

export const runtime = "nodejs";

export const POST = withUser(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { platform, action, url, price } = await req.json();
  if (!(PLATFORMS as readonly string[]).includes(platform) || !["listed", "sold", "delisted"].includes(action))
    return NextResponse.json({ error: "That didn't go through. Refresh the page and try again." }, { status: 400 });
  try {
    const id = (await params).id;
    let item = setPlatformStatus(id, platform as Platform, action, url, null, typeof price === "number" && price >= 0 && price < 100_000 ? price : null);
    if (action === "sold" && platform !== "ebay" && (await autoEndEbay(id))) item = (await import("@/lib/items")).getItem(id)!;
    return NextResponse.json(item);
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg === "Item not found" ? 404 : 409 });
  }
});
