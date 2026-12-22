import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { runCheck, saveCheck, type Source } from "@/lib/check";
import { MAX_PHOTO_MB, readablePhotos, TOO_BIG, UNREADABLE, uploadTooBig } from "@/lib/photo";
import { countItemUse, itemsUsedThisMonth } from "@/lib/users";
import { LinkError, fetchEbayListing, fetchListingPhotos, linkKind, resolveShortLink, type LinkedListing } from "@/lib/listing-link";

export const runtime = "nodejs";
export const maxDuration = 120;

const SOURCES = new Set(["vinted", "depop", "ebay", "other"]);
const num = (v: FormDataEntryValue | null) => { const n = Number(String(v ?? "").replace(/[£,\s]/g, "")); return v === null || String(v).trim() === "" || !isFinite(n) || n < 0 ? null : n; };

/** Fakeometer + Worth it. Photos are checked in memory and never stored. Each check counts as one item from the monthly allowance. */
export const POST = withUser(async (req: Request, _ctx, _user, plan) => {
  if (plan && itemsUsedThisMonth() >= plan.itemsPerMonth)
    return NextResponse.json({ error: `You've used all ${plan.itemsPerMonth} items and checks on ${plan.name} this month.${plan.id === "base" ? " Upgrade to Pro for 150 a month." : " Your allowance resets on the 1st."}`, upgrade: plan.id === "base" }, { status: 402 });
  if (uploadTooBig(req)) return NextResponse.json({ error: TOO_BIG }, { status: 413 });
  const form = await req.formData();
  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 8);
  if (files.some((f) => f.size > MAX_PHOTO_MB * 1024 * 1024)) return NextResponse.json({ error: `Each photo must be under ${MAX_PHOTO_MB} MB.` }, { status: 400 });
  const link = String(form.get("url") ?? "").trim();
  let source = String(form.get("source") ?? "vinted");
  let price = num(form.get("price")), postage = num(form.get("postage"));
  let images: Buffer[] = await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())));
  let listing: Omit<LinkedListing, "images"> | null = null;

  // From a live search result: the photo URL(s) the search already returned, from the sites' own image hosts.
  const photoUrls = form.getAll("photo_url").map(String).slice(0, 4);
  if (!images.length && link && photoUrls.length) {
    const { kind } = linkKind(link);
    images = await fetchListingPhotos(photoUrls);
    if (images.length && kind !== "unknown") {
      source = kind;
      const title = String(form.get("title") ?? "").slice(0, 200);
      listing = { title, price: price ?? 0, postage: postage ?? 0, url: link, image: photoUrls[0] };
    }
  }

  if (!images.length && link) {
    const { kind, ebayId } = linkKind(await resolveShortLink(link));
    if (kind === "vinted" || kind === "depop")
      return NextResponse.json({ error: `${kind === "vinted" ? "Vinted" : "Depop"} doesn't let other sites read its listings, so open the link in Chrome and click Vintify, then "Check this listing". Or upload screenshots here.`, useExtension: true }, { status: 400 });
    if (kind !== "ebay" || !ebayId) return NextResponse.json({ error: "Paste an eBay listing link (with /itm/ in it), or upload photos." }, { status: 400 });
    try {
      const l = await fetchEbayListing(ebayId);
      images = l.images; source = "ebay";
      price ??= l.price; postage ??= l.postage;
      listing = { title: l.title, price: l.price, postage: l.postage, url: l.url, image: l.image };
    } catch (e) {
      if (e instanceof LinkError) return NextResponse.json({ error: e.message }, { status: 400 });
      throw e;
    }
  }
  if (!images.length) return NextResponse.json({ error: "Paste a listing link or add at least one photo or screenshot." }, { status: 400 });

  images = await readablePhotos(images);
  if (!images.length) return NextResponse.json({ error: UNREADABLE }, { status: 400 });

  const input = { price, postage: postage ?? 0, source: (SOURCES.has(source) ? source : "other") as Source, listing: listing ? { title: listing.title } : undefined };
  const result = await runCheck(images, input);
  countItemUse();
  const id = await saveCheck(images, { ...input, url: listing?.url ?? (link || null) }, result);
  return NextResponse.json({ ...result, listing, id });
});
