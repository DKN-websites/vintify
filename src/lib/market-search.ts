import { me } from "./context";
import { demoAllowed } from "./mode";
import { EbayApiError, ebayEnabled, ebaySearch, estimateResale } from "./pricing";
import { score, type DealReason } from "./deals";
import { buyerFee } from "./check";
import { isMatch } from "./relevance";

/**
 * Server-side marketplace search, so deal hunting works on a phone without the browser extension.
 *
 *  - eBay: the official Browse API (EBAY_CLIENT_ID / EBAY_CLIENT_SECRET). Reliable and inside eBay's terms.
 *  - Vinted and Depop: best effort. They have no public API, so this reads the same JSON their own
 *    search pages load. Their terms forbid automated access and they often block server IPs, so a
 *    failure here is normal: that site is reported as unavailable and the others still show.
 *    They block server searches (403), so this is OFF unless SEARCH_VINTED_DEPOP=on. When off, the
 *    Search page shows "Search on Vinted / Depop" buttons instead, plus anything the user's own
 *    browser extension has already found for that search. On a computer the user can also open
 *    the search on Vinted and have the extension bring the results back (see extension-bridge.ts).
 *
 * Only the searched-for query is fetched (one results page per site): nothing is crawled.
 */

export type MarketSite = "ebay" | "vinted" | "depop";
/** Sites searched for deals. Depop is for selling only. */
export const SEARCH_SITES: MarketSite[] = ["ebay", "vinted"];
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
  worth: number | null;  // "Worth it" out of 10 (null when there's no resale value to compare with)
  fake: QuickFake;       // quick guess from price and wording; the full Fakeometer checks the photos
  from_extension?: boolean;
  off_topic?: boolean;   // the site returned it, but it doesn't look like what was searched for
}

/** A free, instant fake-risk guess. Not a photo check: the Fakeometer button runs the real one. */
export interface QuickFake { level: "low" | "medium" | "high"; reason: string }

export interface SourceStatus { site: MarketSite; ok: boolean; count: number; error?: string; off?: boolean; searchUrl: string }
export interface MarketSearch { query: string; results: MarketResult[]; sources: SourceStatus[]; resale: { value: number; count: number }; demo: boolean }

type Raw = Omit<MarketResult, "est_resale" | "est_profit" | "score" | "reasons" | "worth" | "fake" | "from_extension" | "off_topic">;

const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const TIMEOUT = 9000;
export const vintedDepopEnabled = () => /^(1|on|true|yes)$/i.test((process.env.SEARCH_VINTED_DEPOP ?? "").trim());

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
    throw new Blocked(me().is_admin ? "eBay search isn't switched on yet: add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET in Railway." : "eBay search isn't switched on yet. You can open eBay yourself below.");
  }
  const items = await ebaySearch(q, { sort: "newlyListed", maxPrice: max ?? undefined, limit: 40 });
  return items.filter((s) => s.price).map((s) => ({
    site: "ebay" as const, id: `ebay:${s.itemId}`, title: s.title,
    price: num(s.price!.value), shipping: num(s.shippingOptions?.[0]?.shippingCost?.value), buyer_fee: 0, currency: s.price!.currency,
    url: s.itemWebUrl, image: s.image?.imageUrl ?? null, brand: null, size: null, listed_at: s.itemCreationDate ?? null,
  }));
}

// ---------------- Vinted (best effort) ----------------
// Since September 2026 Vinted's catalogue lives at api.<domain>/svc-catalogue/items (the old
// www /api/v2/catalog/items returns 404). It needs the anonymous access_token_web cookie that
// the www host hands out to any visitor, sent as a bearer token.
const VINTED_WWW = "https://www.vinted.co.uk";
const VINTED_API = "https://api.vinted.co.uk/svc-catalogue/items";
let vintedSess: { cookie: string; token: string; anon: string | null; at: number } | null = null;
async function vintedSession(force = false) {
  if (!force && vintedSess && Date.now() - vintedSess.at < 20 * 60_000) return vintedSess;
  const r = await get(`${VINTED_WWW}/`, { Accept: "text/html" });
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).filter(Boolean);
  const token = cookies.find((c) => c.startsWith("access_token_web="))?.slice("access_token_web=".length);
  if (!token) throw new Blocked(blockedMsg("Vinted", r.ok ? 403 : r.status));
  const anon = r.headers.get("x-anon-id") ?? cookies.find((c) => c.startsWith("anon_id="))?.slice(8) ?? null;
  vintedSess = { cookie: cookies.join("; "), token, anon, at: Date.now() };
  return vintedSess;
}

type Money = { amount?: string; currency_code?: string };
interface VintedItem {
  id: number; title?: string; url?: string; brand_title?: string; size_title?: string;
  price?: string | Money; currency?: string; service_fee?: Money | string; total_item_price?: Money;
  item_box?: { first_line?: string; second_line?: string };
  photo?: { url?: string; full_size_url?: string; high_resolution?: { timestamp?: number } } | null;
}
export function parseVinted(j: { items?: VintedItem[] }): Raw[] {
  return (j.items ?? []).map((it) => {
    const price = typeof it.price === "object" ? num(it.price?.amount) : num(it.price);
    const currency = (typeof it.price === "object" ? it.price?.currency_code : it.currency) ?? "GBP";
    const rel = str(it.url);
    const url = rel ? (rel.startsWith("/") ? `${VINTED_WWW}${rel}` : httpsUrl(rel) ?? `${VINTED_WWW}/items/${it.id}`) : `${VINTED_WWW}/items/${it.id}`;
    const fee = typeof it.service_fee === "object" ? num(it.service_fee?.amount) : num(it.service_fee);
    const title = str(it.title) ?? "Vinted listing";
    const second = str(it.item_box?.second_line)?.split("·")[0]?.trim() ?? null;
    const ts = it.photo?.high_resolution?.timestamp;
    return {
      site: "vinted" as const, id: `vinted:${it.id}`, title, price, shipping: 0, buyer_fee: +(fee || buyerFee(price, "vinted")).toFixed(2), currency,
      url, image: httpsUrl(it.photo?.url) ?? httpsUrl(it.photo?.full_size_url),
      brand: str(it.brand_title) ?? str(it.item_box?.first_line), size: str(it.size_title) ?? second,
      listed_at: ts ? new Date(ts * 1000).toISOString() : null,
    };
  }).filter((r) => r.price > 0);
}

async function searchVinted(q: string, max?: number | null): Promise<Raw[]> {
  const u = new URL(VINTED_API);
  u.searchParams.set("search_text", q);
  u.searchParams.set("order", "newest_first");
  u.searchParams.set("per_page", "40");
  u.searchParams.set("page", "1");
  if (max) { u.searchParams.set("price_to", String(max)); u.searchParams.set("currency", "GBP"); }
  for (const retry of [false, true]) {
    const s = await vintedSession(retry);
    const r = await get(u.href, {
      Accept: "application/json", Cookie: s.cookie, Authorization: `Bearer ${s.token}`,
      Origin: VINTED_WWW, Referer: `${VINTED_WWW}/`, ...(s.anon ? { "X-Anon-Id": s.anon } : {}),
    });
    if ((r.status === 401 || r.status === 403) && !retry) continue; // token expired: get a fresh one once
    if (!r.ok) throw new Blocked(blockedMsg("Vinted", r.status));
    const j = await r.json().catch(() => { throw new Blocked("Vinted sent back a page we couldn't read. Open it on Vinted instead."); });
    return parseVinted(j);
  }
  return [];
}

// ---------------- Depop (best effort) ----------------
// Depop's old webapi search endpoint now answers 410 Gone, and its search page renders results on
// the server, so we read the product cards from that page: link, photo, brand, size and price.
const DEPOP_WWW = "https://www.depop.com";
const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<!--.*?-->/g, "");
const fromSlug = (slug: string) => slug.replace(/-[a-z0-9]{4}$/i, "").split("-").slice(1).join(" ").replace(/\b\w/g, (c) => c.toUpperCase());

export function parseDepopHtml(html: string): Raw[] {
  const out: Raw[] = [];
  const seen = new Set<string>();
  for (const part of html.split("<a ").slice(1)) {
    const slug = part.match(/^[^>]*href="\/products\/([^/"?]+)\/?"/i)?.[1];
    if (!slug || seen.has(slug)) continue;
    const card = part.slice(0, part.indexOf("</a>") > 0 ? part.indexOf("</a>") : 6000);
    const priceBlock = card.split("data-product-card-price")[1] ?? card;
    const price = num(priceBlock.match(/£\s?([\d,]+(?:\.\d{1,2})?)/)?.[1]?.replace(/,/g, ""));
    if (!price) continue;
    seen.add(slug);
    const img = card.match(/<img[^>]*\ssrc="(https:\/\/[^"]+)"/i)?.[1] ?? null;
    const alt = decode(card.match(/<img[^>]*\salt="([^"]+)"/i)?.[1] ?? "");
    const details = (card.split("data-product-card-details")[1] ?? "").split("data-product-card-price")[0];
    const texts = [...details.matchAll(/<p[^>]*>([^<]+)<\/p>/g)].map((m) => decode(m[1]).trim()).filter(Boolean);
    const [brand, size] = [texts[0] ?? null, texts[1] ?? null];
    const fromUrl = fromSlug(slug);
    out.push({
      site: "depop", id: `depop:${slug}`, title: fromUrl.length >= 8 ? fromUrl : alt || fromUrl || "Depop listing",
      price, shipping: 0, buyer_fee: 0, currency: "GBP", url: `${DEPOP_WWW}/products/${slug}/`,
      image: httpsUrl(decode(img ?? "")), brand, size, listed_at: null,
    });
  }
  return out;
}

async function searchDepop(q: string, max?: number | null): Promise<Raw[]> {
  const u = new URL(`${DEPOP_WWW}/search/`);
  u.searchParams.set("q", q);
  u.searchParams.set("sort", "newlyListed");
  if (max) u.searchParams.set("priceMax", String(max));
  const r = await get(u.href, { Accept: "text/html,application/xhtml+xml" });
  if (!r.ok) throw new Blocked(blockedMsg("Depop", r.status));
  const html = await r.text();
  const rows = parseDepopHtml(html);
  if (!rows.length && !/no results|couldn.t find/i.test(html)) throw new Blocked("Depop's page didn't list any items we could read. Open it on Depop instead.");
  return rows;
}

// ---------------- all together ----------------
const SEARCHERS: Record<MarketSite, (q: string, max?: number | null) => Promise<Raw[]>> = { ebay: searchEbay, vinted: searchVinted, depop: searchDepop };

/** One site's results for a query, unscored. Throws when the site fails or blocks us. */
export const searchSite = (site: MarketSite, q: string, max?: number | null) => SEARCHERS[site](q, max);

const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);

// ---------------- quick fake check and "worth it" ----------------
/** Brands that are faked a lot, so a very low price is a warning sign. */
const OFTEN_FAKED = ["stone island", "moncler", "canada goose", "cp company", "c.p. company", "supreme", "off-white", "off white", "burberry", "ralph lauren",
  "nike tech", "jordan", "yeezy", "louis vuitton", "gucci", "prada", "balenciaga", "dior", "chanel", "trapstar", "corteiz", "essentials", "fear of god",
  "arc'teryx", "arcteryx", "the north face", "north face", "lacoste", "palm angels", "amiri", "chrome hearts", "bape", "a bathing ape", "dr. martens", "ugg"];
const FAKE_WORDS = /\b(replica|rep|1:1|inspired|dupe|fake|copy|unbranded|not genuine|aaa|style of|look ?alike)\b/i;

export function quickFake(r: Pick<Raw, "title" | "brand" | "price" | "shipping" | "buyer_fee">, resale: number, query: string): QuickFake {
  const text = `${r.title} ${r.brand ?? ""} ${query}`.toLowerCase();
  if (FAKE_WORDS.test(r.title)) return { level: "high", reason: "The title has words like “inspired”, “replica” or “1:1”." };
  const faked = OFTEN_FAKED.some((b) => text.includes(b));
  const ratio = resale ? (r.price + r.shipping + r.buyer_fee) / resale : 1;
  if (faked && ratio < 0.12) return { level: "high", reason: "A brand that's often faked, at a price far below what it normally sells for." };
  if (faked && ratio < 0.25) return { level: "medium", reason: "A brand that's often faked, and cheaper than usual. Check the photos." };
  if (!faked && ratio < 0.1) return { level: "medium", reason: "Much cheaper than usual. Check the photos and the seller's reviews." };
  return { level: "low", reason: faked ? "Often-faked brand, but the price looks normal." : "Nothing looks off from the price and title." };
}

/** "Worth it" out of 10: the deal score, pulled down for fake risk or no profit. */
export function worthOutOf10(score: number, profit: number, resale: number, fake: QuickFake): number | null {
  if (!resale) return null;
  let w = Math.round(score / 10);
  if (profit <= 0) w = Math.min(w, 1);
  if (fake.level === "medium") w -= 1;
  if (fake.level === "high") w = Math.min(w, 2);
  return Math.max(0, Math.min(10, w));
}

/** Scores one listing against the resale value of the search, the same way the deal finder does. */
export function scoreResult(r: Raw, resale: number, query: string): MarketResult {
  const cost = r.price + r.shipping + r.buyer_fee;
  const fake = quickFake(r, resale, query);
  // Don't value socks as a hoodie: show it last, without a profit.
  if (!isMatch(query, r.title, r.brand)) return { ...r, est_resale: 0, est_profit: 0, score: 0, reasons: [], worth: null, fake, off_topic: true };
  if (!resale) return { ...r, est_resale: 0, est_profit: 0, score: 0, reasons: [], worth: null, fake };
  const reasons: DealReason[] = [];
  const brand = words(query)[0];
  if (brand && brand.length > 2 && !r.title.toLowerCase().includes(brand) && !(r.brand ?? "").toLowerCase().includes(brand)) reasons.push("misspelt");
  if (r.title.trim().length < 20) reasons.push("poor_listing");
  if (r.listed_at && Date.now() - Date.parse(r.listed_at) < 24 * 3600_000) reasons.push("new");
  const s = score(cost, resale, reasons);
  if (cost < resale * 0.7) reasons.unshift("underpriced");
  return { ...r, est_resale: +resale.toFixed(2), est_profit: s.profit, score: s.score, reasons, worth: worthOutOf10(s.score, s.profit, resale, fake), fake };
}

const cache = new Map<string, { at: number; v: MarketSearch }>();
const CACHE_MS = 5 * 60_000;

/** What a search resells for. Shared for a few minutes, so live results and the extension's agree. */
type Resale = { value: number; count: number };
const resaleCache = new Map<string, { at: number; v: Promise<Resale> }>();
function resaleFor(q: string): Promise<Resale> {
  if (!ebayEnabled()) return Promise.resolve({ value: demoAllowed() ? 30 + (q.length % 5) * 7 : 0, count: 0 });
  const key = q.toLowerCase();
  const hit = resaleCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.v;
  const v = estimateResale(q).catch(() => { resaleCache.delete(key); return { value: 0, count: 0 }; });
  resaleCache.set(key, { at: Date.now(), v });
  if (resaleCache.size > 200) resaleCache.delete(resaleCache.keys().next().value!);
  return v;
}

/** Scores Vinted listings the user's own extension just read for this search. */
export async function scoreVintedListings(query: string, listings: { id: string; title: string; price: number; url: string; image?: string | null; brand?: string | null; size?: string | null }[], maxPrice?: number | null): Promise<MarketResult[]> {
  const q = query.trim().slice(0, 100);
  const resale = await resaleFor(q);
  return listings.filter((l) => l.price > 0 && (!maxPrice || l.price <= maxPrice)).map((l) => scoreResult({
    site: "vinted", id: `vinted:${l.id}`, title: l.title.trim().slice(0, 200), price: l.price, shipping: 0, buyer_fee: +buyerFee(l.price, "vinted").toFixed(2), currency: "GBP",
    url: l.url, image: httpsUrl(l.image), brand: l.brand ?? null, size: l.size ?? null, listed_at: null,
  }, resale.value, q));
}

/**
 * Searches eBay (and Vinted, if the server is allowed to try) at the same time. A site that fails or times out is reported in
 * `sources` and simply has no results; it never fails the whole search.
 */
export async function searchMarkets(query: string, opts: { maxPrice?: number | null; sites?: MarketSite[] } = {}): Promise<MarketSearch> {
  const q = query.trim().slice(0, 100);
  const sites = (opts.sites ?? SEARCH_SITES).filter((s) => SEARCH_SITES.includes(s) && (s === "ebay" || vintedDepopEnabled()));
  const key = JSON.stringify([q.toLowerCase(), opts.maxPrice ?? null, sites]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.v;

  const [settled, resale] = await Promise.all([
    Promise.allSettled(sites.map((s) => SEARCHERS[s](q, opts.maxPrice))),
    resaleFor(q),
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
      const msg = e instanceof Blocked || e instanceof EbayApiError ? e.message : e?.name === "TimeoutError" ? `${SITE_NAME[site]} took too long to answer. Open it on ${SITE_NAME[site]} instead.` : `Couldn't search ${SITE_NAME[site]} right now. Open it on ${SITE_NAME[site]} instead.`;
      sources.push({ ...base, ok: false, count: 0, error: msg });
    }
  });
  if (!vintedDepopEnabled()) sources.push({ site: "vinted", ok: false, off: true, count: 0, searchUrl: searchUrl.vinted(q, opts.maxPrice) });

  results.sort((a, b) => (b.worth ?? -1) - (a.worth ?? -1) || b.score - a.score || a.price + a.shipping + a.buyer_fee - (b.price + b.shipping + b.buyer_fee));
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
