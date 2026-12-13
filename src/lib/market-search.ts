import { demoAllowed } from "./mode";
import { ebayEnabled, ebaySearch, estimateResale } from "./pricing";
import { score, type DealReason } from "./deals";
import { buyerFee } from "./check";

/**
 * Server-side marketplace search, so deal hunting works on a phone without the browser extension.
 *
 *  - eBay: the official Browse API (EBAY_CLIENT_ID / EBAY_CLIENT_SECRET). Reliable and inside eBay's terms.
 *  - Vinted and Depop: best effort. They have no public API, so this reads the same JSON their own
 *    search pages load. Their terms forbid automated access and they often block server IPs, so a
 *    failure here is normal: that site is reported as unavailable and the others still show.
 *    Set SEARCH_VINTED_DEPOP=off to switch these two off entirely.
 *
 * Only the searched-for query is fetched (one results page per site): nothing is crawled.
 */

export type MarketSite = "ebay" | "vinted" | "depop";
export const SITE_NAME: Record<MarketSite, string> = { ebay: "eBay", vinted: "Vinted", depop: "Depop" };

export interface MarketResult {
  site: MarketSite;
  id: string;            // `${site}:${listing id}`
  title: string;
  price: number;         // asking price
  shipping: number;      // postage to you, when the site tells us (else 0)
  buyer_fee: number;     // e.g. Vinted Buyer Protection
  currency: string;
  url: string;
  image: string | null;
  brand: string | null;
  size: string | null;
  listed_at: string | null;
  // deal scoring (0 when there's not enough eBay data to value it)
  est_resale: number;
  est_profit: number;
  score: number;
  reasons: DealReason[];
}

export interface SourceStatus { site: MarketSite; ok: boolean; count: number; error?: string; searchUrl: string }
export interface MarketSearch { query: string; results: MarketResult[]; sources: SourceStatus[]; resale: { value: number; count: number }; demo: boolean }

type Raw = Omit<MarketResult, "est_resale" | "est_profit" | "score" | "reasons">;

const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const TIMEOUT = 9000;
export const vintedDepopEnabled = () => !/^(0|off|false|no)$/i.test(process.env.SEARCH_VINTED_DEPOP ?? "");

export const searchUrl: Record<MarketSite, (q: string, max?: number | null) => string> = {
  ebay: (q, max) => `https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(q)}&_sop=10${max ? `&_udhi=${max}` : ""}`,
  vinted: (q, max) => `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(q)}&order=newest_first${max ? `&price_to=${max}&currency=GBP` : ""}`,
  depop: (q, max) => `https://www.depop.com/search/?q=${encodeURIComponent(q)}&sort=newlyListed${max ? `&priceMax=${max}` : ""}`,
};

const num = (v: unknown) => { const n = typeof v === "number" ? v : parseFloat(String(v ?? "")); return isFinite(n) ? n : 0; };
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const httpsUrl = (v: unknown) => { const s = str(v); try { return s && new URL(s).protocol === "https:" ? s : null; } catch { return null; } };

async function get(url: string, headers: Record<string, string> = {}) {
  return fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-GB,en;q=0.9", ...headers }, signal: AbortSignal.timeout(TIMEOUT), redirect: "follow", cache: "no-store" });
}
class Blocked extends Error {}
const blockedMsg = (site: string, status: number) =>
  status === 403 || status === 401 || status === 429 ? `${site} blocked the search from our server (${status}). Open it on ${site} instead.` : `${site} didn't answer (${status}). Open it on ${site} instead.`;

// ---------------- eBay (official API) ----------------
async function searchEbay(q: string, max?: number | null): Promise<Raw[]> {
  if (!ebayEnabled()) {
    if (demoAllowed()) return demoResults(q);
    throw new Blocked("eBay search isn't switched on yet: add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET.");
  }
  const items = await ebaySearch(q, { sort: "newlyListed", maxPrice: max ?? undefined, limit: 40 });
  return items.filter((s) => s.price).map((s) => ({
    site: "ebay" as const, id: `ebay:${s.itemId}`, title: s.title,
    price: num(s.price!.value), shipping: num(s.shippingOptions?.[0]?.shippingCost?.value), buyer_fee: 0, currency: s.price!.currency,
    url: s.itemWebUrl, image: s.image?.imageUrl ?? null, brand: null, size: null, listed_at: s.itemCreationDate ?? null,
  }));
}

// ---------------- Vinted (best effort) ----------------
let vintedCookie: { v: string; at: number } | null = null;
async function vintedSession(force = false) {
  if (!force && vintedCookie && Date.now() - vintedCookie.at < 20 * 60_000) return vintedCookie.v;
  const r = await get("https://www.vinted.co.uk/", { Accept: "text/html" });
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).filter(Boolean);
  if (!cookies.some((c) => c.startsWith("access_token_web="))) throw new Blocked(blockedMsg("Vinted", r.ok ? 403 : r.status));
  vintedCookie = { v: cookies.join("; "), at: Date.now() };
  return vintedCookie.v;
}

interface VintedItem {
  id: number; title?: string; url?: string; brand_title?: string; size_title?: string;
  price?: string | { amount?: string; currency_code?: string }; currency?: string;
  photo?: { url?: string; full_size_url?: string; high_resolution?: { timestamp?: number } } | null;
}
export function parseVinted(j: { items?: VintedItem[] }): Raw[] {
  return (j.items ?? []).map((it) => {
    const price = typeof it.price === "object" ? num(it.price?.amount) : num(it.price);
    const currency = (typeof it.price === "object" ? it.price?.currency_code : it.currency) ?? "GBP";
    const url = httpsUrl(it.url) ?? `https://www.vinted.co.uk/items/${it.id}`;
    const title = str(it.title) ?? "Vinted listing";
    return {
      site: "vinted" as const, id: `vinted:${it.id}`, title, price, shipping: 0, buyer_fee: +buyerFee(price, "vinted").toFixed(2), currency,
      url, image: httpsUrl(it.photo?.url) ?? httpsUrl(it.photo?.full_size_url), brand: str(it.brand_title), size: str(it.size_title),
      listed_at: it.photo?.high_resolution?.timestamp ? new Date(it.photo.high_resolution.timestamp * 1000).toISOString() : null,
    };
  }).filter((r) => r.price > 0);
}

async function searchVinted(q: string, max?: number | null): Promise<Raw[]> {
  const u = new URL("https://www.vinted.co.uk/api/v2/catalog/items");
  u.searchParams.set("search_text", q);
  u.searchParams.set("order", "newest_first");
  u.searchParams.set("per_page", "40");
  if (max) { u.searchParams.set("price_to", String(max)); u.searchParams.set("currency", "GBP"); }
  for (const retry of [false, true]) {
    const r = await get(u.href, { Accept: "application/json", Cookie: await vintedSession(retry) });
    if (r.status === 401 && !retry) continue; // session expired: fetch a fresh one once
    if (!r.ok) throw new Blocked(blockedMsg("Vinted", r.status));
    const j = await r.json().catch(() => { throw new Blocked("Vinted sent back a page we couldn't read. Open it on Vinted instead."); });
    return parseVinted(j);
  }
  return [];
}

// ---------------- Depop (best effort) ----------------
type DepopPrice = { priceAmount?: string; currencyName?: string; nationalShippingCost?: string; price_amount?: string; currency_name?: string; national_shipping_cost?: string; discounted_price_amount?: string; discountedPriceAmount?: string };
interface DepopProduct {
  id: number | string; slug?: string; description?: string; brand_name?: string; brandName?: string; date_created?: string; dateCreated?: string;
  price?: DepopPrice; preview?: Record<string, string>; pictures?: { formats?: Record<string, { url?: string }> }[] | Record<string, string>[];
  sizes?: string[]; size?: string;
}
const fromSlug = (slug: string) => slug.replace(/-[a-z0-9]{3,5}$/i, "").split("-").slice(1).join(" ").replace(/\b\w/g, (c) => c.toUpperCase());
function depopImage(p: DepopProduct) {
  const pv = p.preview ?? {};
  const pic = p.pictures?.[0] as ({ formats?: Record<string, { url?: string }> } & Record<string, unknown>) | undefined;
  return httpsUrl(pv["640"] ?? pv["480"] ?? Object.values(pv)[0]) ?? httpsUrl(pic?.formats?.P2?.url ?? pic?.formats?.P0?.url) ?? httpsUrl(pic?.["640"] ?? pic?.["480"]);
}
export function parseDepop(j: { products?: DepopProduct[] }): Raw[] {
  return (j.products ?? []).map((p) => {
    const pr = p.price ?? {};
    const full = num(pr.discountedPriceAmount ?? pr.discounted_price_amount) || num(pr.priceAmount ?? pr.price_amount);
    const slug = str(p.slug) ?? String(p.id);
    const desc = str(p.description)?.split("\n")[0].slice(0, 90);
    return {
      site: "depop" as const, id: `depop:${p.id}`, title: desc || fromSlug(slug) || "Depop listing",
      price: full, shipping: num(pr.nationalShippingCost ?? pr.national_shipping_cost), buyer_fee: 0, currency: pr.currencyName ?? pr.currency_name ?? "GBP",
      url: `https://www.depop.com/products/${encodeURIComponent(slug)}/`, image: depopImage(p),
      brand: str(p.brand_name ?? p.brandName), size: str(p.sizes?.[0] ?? p.size), listed_at: str(p.date_created ?? p.dateCreated),
    };
  }).filter((r) => r.price > 0);
}

async function searchDepop(q: string, max?: number | null): Promise<Raw[]> {
  const u = new URL("https://webapi.depop.com/api/v3/search/products/");
  u.searchParams.set("what", q);
  u.searchParams.set("items_per_page", "40");
  u.searchParams.set("country", "gb");
  u.searchParams.set("currency", "GBP");
  u.searchParams.set("sort", "newlyListed");
  if (max) u.searchParams.set("price_max", String(max));
  const r = await get(u.href, { Accept: "application/json", Origin: "https://www.depop.com", Referer: "https://www.depop.com/" });
  if (!r.ok) throw new Blocked(blockedMsg("Depop", r.status));
  const j = await r.json().catch(() => { throw new Blocked("Depop sent back a page we couldn't read. Open it on Depop instead."); });
  return parseDepop(j);
}

// ---------------- all together ----------------
const SEARCHERS: Record<MarketSite, (q: string, max?: number | null) => Promise<Raw[]>> = { ebay: searchEbay, vinted: searchVinted, depop: searchDepop };

/** One site's results for a query, unscored. Throws when the site fails or blocks us. */
export const searchSite = (site: MarketSite, q: string, max?: number | null) => SEARCHERS[site](q, max);

const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);

/** Scores one listing against the resale value of the search, the same way the deal finder does. */
export function scoreResult(r: Raw, resale: number, query: string): MarketResult {
  const cost = r.price + r.shipping + r.buyer_fee;
  if (!resale) return { ...r, est_resale: 0, est_profit: 0, score: 0, reasons: [] };
  const reasons: DealReason[] = [];
  const brand = words(query)[0];
  if (brand && brand.length > 2 && !r.title.toLowerCase().includes(brand) && !(r.brand ?? "").toLowerCase().includes(brand)) reasons.push("misspelt");
  if (r.title.trim().length < 20) reasons.push("poor_listing");
  if (r.listed_at && Date.now() - Date.parse(r.listed_at) < 24 * 3600_000) reasons.push("new");
  const s = score(cost, resale, reasons);
  if (cost < resale * 0.7) reasons.unshift("underpriced");
  return { ...r, est_resale: +resale.toFixed(2), est_profit: s.profit, score: s.score, reasons };
}

const cache = new Map<string, { at: number; v: MarketSearch }>();
const CACHE_MS = 5 * 60_000;

/**
 * Searches eBay, Vinted and Depop at the same time. A site that fails or times out is reported in
 * `sources` and simply has no results; it never fails the whole search.
 */
export async function searchMarkets(query: string, opts: { maxPrice?: number | null; sites?: MarketSite[] } = {}): Promise<MarketSearch> {
  const q = query.trim().slice(0, 100);
  const sites = (opts.sites ?? ["ebay", "vinted", "depop"]).filter((s) => s === "ebay" || vintedDepopEnabled());
  const key = JSON.stringify([q.toLowerCase(), opts.maxPrice ?? null, sites]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.v;

  const [settled, resale] = await Promise.all([
    Promise.allSettled(sites.map((s) => SEARCHERS[s](q, opts.maxPrice))),
    ebayEnabled() ? estimateResale(q).catch(() => ({ value: 0, count: 0 })) : Promise.resolve(demoAllowed() ? { value: 30 + (q.length % 5) * 7, count: 0 } : { value: 0, count: 0 }),
  ]);

  const sources: SourceStatus[] = [];
  const results: MarketResult[] = [];
  settled.forEach((s, i) => {
    const site = sites[i];
    const base = { site, searchUrl: searchUrl[site](q, opts.maxPrice) };
    if (s.status === "fulfilled") {
      const rows = s.value.filter((r) => !opts.maxPrice || r.price <= opts.maxPrice).map((r) => scoreResult(r, resale.value, q));
      results.push(...rows);
      sources.push({ ...base, ok: true, count: rows.length });
    } else {
      const e = s.reason as Error;
      const msg = e instanceof Blocked ? e.message : e?.name === "TimeoutError" ? `${SITE_NAME[site]} took too long to answer. Open it on ${SITE_NAME[site]} instead.` : `Couldn't search ${SITE_NAME[site]} right now. Open it on ${SITE_NAME[site]} instead.`;
      sources.push({ ...base, ok: false, count: 0, error: msg });
    }
  });
  if (!vintedDepopEnabled()) for (const site of ["vinted", "depop"] as const) sources.push({ site, ok: false, count: 0, error: `${SITE_NAME[site]} search is switched off. Open it on ${SITE_NAME[site]} instead.`, searchUrl: searchUrl[site](q, opts.maxPrice) });

  results.sort((a, b) => b.score - a.score || a.price + a.shipping + a.buyer_fee - (b.price + b.shipping + b.buyer_fee));
  const v: MarketSearch = { query: q, results, sources, resale, demo: !ebayEnabled() };
  cache.set(key, { at: Date.now(), v });
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return v;
}

function demoResults(q: string): Raw[] {
  const base = 30 + (q.length % 5) * 7;
  return [0.35, 0.5, 0.7, 0.9].map((f, i) => ({
    site: "ebay" as const, id: `ebay:demo-${i}`, title: `${q} ${["great condition", "vintage", "size M", "bundle"][i]}`,
    price: +(base * f).toFixed(2), shipping: 3.2, buyer_fee: 0, currency: "GBP", url: searchUrl.ebay(q), image: null, brand: null, size: null,
    listed_at: new Date(Date.now() - i * 5 * 3600_000).toISOString(),
  }));
}
