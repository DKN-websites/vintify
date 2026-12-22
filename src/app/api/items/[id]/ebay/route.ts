import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { needsPro } from "@/lib/allowance";
import { aspectsFor, EbayError, endListing, publishListing, sellConnected, suggestCategories } from "@/lib/ebay";
import { ebayEnabled } from "@/lib/pricing";
import { parseEbayId } from "@/lib/ebay-sync";
import { getItem, setPlatformStatus } from "@/lib/items";

export const runtime = "nodejs";
export const maxDuration = 120;
type Ctx = { params: Promise<{ id: string }> };

const fail = (e: unknown) => NextResponse.json({ error: (e as Error).message }, { status: e instanceof EbayError ? (e.status >= 500 ? 502 : e.status) : 500 });

/** eBay posting needs the app's eBay keys on the server and the seller's own eBay sign-in. */
function notReady(needSignIn: boolean) {
  if (!ebayEnabled()) return NextResponse.json({ error: "Posting to eBay from Vintify isn't switched on yet. You can still list it yourself with the steps below." }, { status: 503 });
  if (needSignIn && !sellConnected()) return NextResponse.json({ error: "Connect your eBay account in Settings first.", connect: "/settings" }, { status: 400 });
  return null;
}

/** Category suggestions and item specifics for the chosen category. */
export const GET = withUser(async (req: Request, { params }: Ctx) => {
  const blocked = notReady(false);
  if (blocked) return blocked;
  const item = getItem((await params).id);
  if (!item?.attributes) return NextResponse.json({ error: "Fill in the item details first, at the top of this page." }, { status: 400 });
  try {
    const categories = await suggestCategories(item.attributes);
    const categoryId = new URL(req.url).searchParams.get("category") || categories[0]?.id;
    const aspects = categoryId ? await aspectsFor(categoryId, item.attributes) : [];
    return NextResponse.json({ categories, categoryId, aspects });
  } catch (e) {
    return fail(e);
  }
});

/** Publish (or update) the eBay listing. */
export const POST = withUser(async (req: Request, { params }: Ctx, _user, plan) => {
  const refused = needsPro(plan, "Posting to eBay");
  if (refused) return refused;
  const blocked = notReady(true);
  if (blocked) return blocked;
  const item = getItem((await params).id);
  if (!item?.attributes) return NextResponse.json({ error: "Fill in the item details first, at the top of this page." }, { status: 400 });
  if (item.status === "sold") return NextResponse.json({ error: "This item has already sold." }, { status: 409 });
  const draft = item.listings?.find((l) => l.platform === "ebay");
  if (!draft) return NextResponse.json({ error: "Write the listings first." }, { status: 400 });
  if (!(draft.price > 0)) return NextResponse.json({ error: "Set a price for the eBay listing first." }, { status: 400 });
  const { categoryId, aspects, postageId } = await req.json();
  if (!categoryId) return NextResponse.json({ error: "Choose an eBay category first." }, { status: 400 });
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
  if (!base.startsWith("https://")) return NextResponse.json({ error: "eBay can't reach your photos because Vintify isn't running on its public web address." }, { status: 400 });
  try {
    const r = await publishListing({
      sku: item.id, title: draft.title, description: draft.description, price: draft.price, categoryId,
      aspects: aspects ?? {}, fulfillmentPolicyId: typeof postageId === "string" ? postageId : undefined, attrs: item.attributes,
      imageUrls: item.photos.map((p) => `${base}/api/files/${p.enhanced_file ?? p.original_file}`),
    });
    return NextResponse.json(setPlatformStatus(item.id, "ebay", "listed", r.url, `${r.offerId}:${r.listingId}`));
  } catch (e) {
    return fail(e);
  }
});

/** End the eBay listing. */
export const DELETE = withUser(async (_: Request, { params }: Ctx) => {
  const item = getItem((await params).id);
  const l = item?.platform_listings.find((x) => x.platform === "ebay");
  const { offerId } = parseEbayId(l?.external_id ?? null);
  if (!item || !offerId) return NextResponse.json({ error: "This item isn't listed on eBay through Vintify." }, { status: 400 });
  try {
    await endListing(offerId);
    return NextResponse.json(setPlatformStatus(item.id, "ebay", "delisted"));
  } catch (e) {
    return fail(e);
  }
});
