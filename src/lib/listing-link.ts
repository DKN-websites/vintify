import { EBAY_ENV, MARKETPLACE, ebayEnabled, ebayToken } from "./pricing";
import { requireLive } from "./mode";

/**
 * Turns a pasted listing link into photos + price for the Fakeometer.
 * eBay links are read through eBay's official Browse API. Vinted and Depop have no API and ban
 * server-side scraping, so a pasted Vinted or Depop link is checked through the browser extension.
 * Results from the live search (market-search.ts) already carry their photo URL, so those are
 * checked by fetching just that photo from the site's image host (fetchListingPhotos).
 */
export type LinkKind = "ebay" | "vinted" | "depop" | "unknown";

export function linkKind(raw: string): { kind: LinkKind; ebayId?: string } {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return { kind: "unknown" }; }
  const h = u.hostname.toLowerCase();
  if (/(^|\.)ebay\.(co\.uk|com|ie|de|fr|it|es|com\.au|ca)$/.test(h)) {
    const id = u.pathname.match(/\/itm\/(?:[^/]+\/)?(\d{9,15})/)?.[1] ?? u.searchParams.get("item") ?? undefined;
    return { kind: "ebay", ebayId: id && /^\d{9,15}$/.test(id) ? id : undefined };
  }
  if (/(^|\.)vinted\.[a-z.]+$/.test(h)) return { kind: "vinted" };
  if (/(^|\.)depop\.com$/.test(h)) return { kind: "depop" };
  return { kind: "unknown" };
}

/** eBay app share links (ebay.us/…) are redirects to the real /itm/ page: follow them without loading the page. */
export async function resolveShortLink(raw: string): Promise<string> {
  let url = raw.trim();
  for (let i = 0; i < 3; i++) {
    let u: URL; try { u = new URL(url); } catch { return url; }
    if (!/(^|\.)ebay\.us$/.test(u.hostname)) return url;
    const r = await fetch(u.href, { method: "HEAD", redirect: "manual" }).catch(() => null);
    const next = r?.headers.get("location");
    if (!next) return url;
    url = new URL(next, u).href;
  }
  return url;
}

export interface LinkedListing { title: string; price: number; postage: number; url: string; image: string | null; images: Buffer[] }

const IMG_HOST = /(^|\.)ebayimg\.com$/;

export async function fetchEbayListing(id: string): Promise<LinkedListing> {
  if (!ebayEnabled()) requireLive("Checking eBay links");
  const res = await fetch(`https://${EBAY_ENV}/buy/browse/v1/item/get_item_by_legacy_id?legacy_item_id=${id}`, {
    headers: { Authorization: `Bearer ${await ebayToken()}`, "X-EBAY-C-MARKETPLACE-ID": MARKETPLACE },
  });
  if (res.status === 404) throw new LinkError("That eBay listing wasn't found. It may have ended or been removed.");
  if (!res.ok) throw new LinkError(`eBay didn't return that listing (${res.status}). Try again, or upload screenshots instead.`);
  const j = await res.json() as {
    title: string; itemWebUrl: string; price?: { value: string }; image?: { imageUrl: string }; additionalImages?: { imageUrl: string }[];
    shippingOptions?: { shippingCost?: { value: string } }[];
  };
  const urls = [j.image?.imageUrl, ...(j.additionalImages ?? []).map((i) => i.imageUrl)]
    .filter((x): x is string => !!x)
    .filter((x) => { try { const u = new URL(x); return u.protocol === "https:" && IMG_HOST.test(u.hostname); } catch { return false; } })
    .slice(0, 8);
  const images: Buffer[] = [];
  for (const b of await Promise.all(urls.map(async (u) => {
    const r = await fetch(u).catch(() => null);
    return r?.ok ? Buffer.from(await r.arrayBuffer()) : null;
  }))) if (b && b.length < 15 * 1024 * 1024) images.push(b);
  if (!images.length) throw new LinkError("Couldn't load the photos from that eBay listing.");
  return {
    title: j.title, url: j.itemWebUrl, image: urls[0] ?? null, images,
    price: Number(j.price?.value ?? 0), postage: Number(j.shippingOptions?.[0]?.shippingCost?.value ?? 0),
  };
}

/** A problem with the link itself; its message is safe to show to the user. */
export class LinkError extends Error {}

/** Photo hosts of the three marketplaces. Only these are fetched, over https, so this can't be pointed elsewhere. */
const PHOTO_HOSTS = /(^|\.)(ebayimg\.com|vinted\.net|depop\.com)$/;

/** Downloads listing photos that a live search returned, for the Fakeometer. Unreachable photos are skipped. */
export async function fetchListingPhotos(urls: string[]): Promise<Buffer[]> {
  const ok = urls.filter((x) => { try { const u = new URL(x); return u.protocol === "https:" && PHOTO_HOSTS.test(u.hostname); } catch { return false; } }).slice(0, 4);
  const out = await Promise.all(ok.map(async (u) => {
    const r = await fetch(u, { redirect: "error", signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (!r?.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length < 15 * 1024 * 1024 ? b : null;
  }));
  return out.filter((b) => b !== null) as Buffer[];
}
