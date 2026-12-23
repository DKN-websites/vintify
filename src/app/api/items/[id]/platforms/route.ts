import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { withUser } from "@/lib/auth";
import { getItem, setPlatformStatus, undoSale } from "@/lib/items";
import { autoEndEbay } from "@/lib/ebay-sync";
import { PLATFORM_RULES } from "@/lib/platforms";
import { setMoney } from "@/lib/profit";
import { PLATFORMS } from "@/lib/types";
import { siteLink } from "@/lib/url";

export const runtime = "nodejs";
const money = z.number().min(0).max(100_000).nullish();
const schema = z.object({
  platform: z.enum(PLATFORMS), action: z.enum(["listed", "sold", "delisted", "unsold"]),
  url: z.string().max(2000).nullish(), price: money, paid: money,
});

export const POST = withUser(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That didn't go through. Refresh the page and try again." }, { status: 400 });
  const { platform, action, url, price, paid } = parsed.data;
  // People often paste the whole message a site's Share button makes, so the link is picked out of it.
  const link = url?.trim() ? siteLink(url, platform) : null;
  if (url?.trim() && !link) return NextResponse.json({ error: `That doesn't look like ${platform === "ebay" ? "an" : "a"} ${PLATFORM_RULES[platform].name} link. Open your listing there, tap Share and copy the link.` }, { status: 400 });
  try {
    const id = (await params).id;
    if (action === "unsold") return NextResponse.json(undoSale(id));
    setPlatformStatus(id, platform, action, link, null, price);
    if (action === "sold") {
      if (paid != null) setMoney(`item:${id}`, { paid });
      if (platform !== "ebay") await autoEndEbay(id);
    }
    return NextResponse.json(getItem(id));
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg === "Item not found" ? 404 : 409 });
  }
});
