import { PLATFORM_RULES } from "./platforms";
import { PLATFORMS, type Comparable, type ItemAttributes, type PricingResult } from "./types";

import { isMatch } from "./relevance";
import { demoAllowed, requireLive } from "./mode";

export const EBAY_ENV = process.env.EBAY_ENV?.trim() === "sandbox" ? "api.sandbox.ebay.com" : "api.ebay.com";
export const MARKETPLACE = process.env.EBAY_MARKETPLACE_ID || "EBAY_GB";

/** Railway values pasted with quotes or a trailing space/newline are a common cause of "invalid_client". */
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim();
export const ebayKeys = () => ({ id: clean(process.env.EBAY_CLIENT_ID), secret: clean(process.env.EBAY_CLIENT_SECRET) });

export function ebayEnabled() {
  const k = ebayKeys();
  return Boolean(k.id && k.secret);
}

/** An eBay problem whose message says what to fix; safe to show (never contains the keys). */
export class EbayApiError extends Error {}

let token: { value: string; expires: number } | null = null;
export async function ebayToken() {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const { id, secret } = ebayKeys();
  const sandboxKey = /-SBX-/i.test(id);
  if (sandboxKey && !EBAY_ENV.includes("sandbox"))
    throw new EbayApiError("EBAY_CLIENT_ID is a Sandbox key (it contains SBX). Use the Production keyset from developer.ebay.com → My Keys, or set EBAY_ENV=sandbox.");
  const basic = Buffer.from(`${id}:${secret}`).toString("base64");
  const res = await fetch(`https://${EBAY_ENV}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: "https://api.ebay.com/oauth/api_scope" }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({})) as { error?: string; error_description?: string };
    console.error("[vintify] eBay token request failed", res.status, j.error, j.error_description);
    if (j.error === "invalid_client")
      throw new EbayApiError(`eBay rejected the app keys (invalid_client). Check EBAY_CLIENT_ID is the Production App ID and EBAY_CLIENT_SECRET is the Production Cert ID from the same keyset. If they're right, the Production keyset may be switched off: on developer.ebay.com → Alerts & Notifications, set up "Marketplace account deletion" (endpoint ${process.env.APP_URL || "https://vintify.uk"}/api/ebay/account-deletion).`);
    if (j.error === "invalid_scope")
      throw new EbayApiError("eBay refused the search permission (invalid_scope). Your eBay app keyset needs the public Buy API scope.");
    throw new EbayApiError(`eBay sign-in for the app failed (${res.status}${j.error ? ` ${j.error}` : ""}${j.error_description ? `: ${j.error_description}` : ""}).`);
  }
  const j = await res.json();
  token = { value: j.access_token, expires: Date.now() + j.expires_in * 1000 };
  return token.value;
}

export interface EbaySummary {
  itemId: string;
  title: string;
  price?: { value: string; currency: string };
  condition?: string;
  itemWebUrl: string;
  image?: { imageUrl: string };
  additionalImages?: { imageUrl: string }[];
  itemCreationDate?: string;
  shippingOptions?: { shippingCost?: { value: string } }[];
}

/** Search active listings via the official eBay Browse API (application token, no user login needed). */
export async function ebaySearch(
  q: string,
  opts: { limit?: number; sort?: "newlyListed" | "price"; maxPrice?: number } = {}
): Promise<EbaySummary[]> {
  const url = new URL(`https://${EBAY_ENV}/buy/browse/v1/item_summary/search`);
  url.searchParams.set("q", q);
  url.searchParams.set("limit", String(opts.limit ?? 50));
  const filters = ["buyingOptions:{FIXED_PRICE}"];
  if (opts.maxPrice) filters.push(`price:[..${opts.maxPrice}]`, "priceCurrency:GBP");
  url.searchParams.set("filter", filters.join(","));
  if (opts.sort) url.searchParams.set("sort", opts.sort);
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${await ebayToken()}`, "X-EBAY-C-MARKETPLACE-ID": MARKETPLACE },
  });
  if (res.status === 429) throw new EbayApiError("eBay's daily search limit for this app is used up. It resets at midnight US Pacific time.");
  if (!res.ok) {
    const j = await res.json().catch(() => ({})) as { errors?: { errorId?: number; message?: string; longMessage?: string }[] };
    const e = j.errors?.[0];
    console.error("[vintify] eBay search failed", res.status, JSON.stringify(j).slice(0, 500));
    if (res.status === 401 || res.status === 403) { token = null; throw new EbayApiError(`eBay refused the search (${res.status}${e?.message ? `: ${e.message}` : ""}). The keys work but this app may not have Browse API access, or the marketplace (${MARKETPLACE}) isn't allowed.`); }
    throw new EbayApiError(`eBay search failed (${res.status}${e?.message ? `: ${e.message}` : ""}).`);
  }
  const j = await res.json();
  return (j.itemSummaries ?? []) as EbaySummary[];
}

async function ebayComparables(q: string): Promise<Comparable[]> {
  return (await ebaySearch(q))
    .filter((s) => s.price)
    .map((s) => ({
      platform: "ebay" as const,
      title: s.title,
      price: parseFloat(s.price!.value),
      currency: s.price!.currency,
      condition: s.condition,
      url: s.itemWebUrl,
      image: s.image?.imageUrl,
      sold: false,
    }));
}

/** Median asking price for a query, discounted toward sold prices. Used by the deal finder. */
const resaleCache = new Map<string, { at: number; value: number; count: number }>();
export async function estimateResale(q: string): Promise<{ value: number; count: number }> {
  // Every customer shares one daily limit of eBay calls, and values move slowly, so each is reused for up to 6 hours.
  const key = q.trim().toLowerCase().replace(/\s+/g, " ");
  const hit = resaleCache.get(key);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return { value: hit.value, count: hit.count };
  const est = await workOutResale(q);
  if (resaleCache.size > 2000) resaleCache.clear();
  resaleCache.set(key, { at: Date.now(), ...est });
  return est;
}

async function workOutResale(q: string): Promise<{ value: number; count: number }> {
  const found = await ebayComparables(q);
  // Value it from the same kind of item, when there are enough of them.
  const same = found.filter((c) => isMatch(q, c.title));
  const prices = (same.length >= 4 ? same : found).map((c) => c.price).sort((a, b) => a - b);
  if (prices.length < 4) return { value: 0, count: prices.length };
  const q1 = quantile(prices, 0.25), q3 = quantile(prices, 0.75), iqr = q3 - q1;
  const kept = prices.filter((p) => p >= q1 - 1.5 * iqr && p <= q3 + 1.5 * iqr);
  return { value: quantile(kept, 0.5) * 0.85, count: kept.length };
}

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

const CONDITION_FACTOR: Record<ItemAttributes["condition"], number> = {
  new_with_tags: 1.15,
  new_without_tags: 1.05,
  very_good: 1.0,
  good: 0.88,
  satisfactory: 0.7,
};

const round = (n: number) => Math.max(1, Math.round(n));

export async function priceItem(attrs: ItemAttributes): Promise<PricingResult> {
  const query = attrs.search_query || `${attrs.brand} ${attrs.item_type} ${attrs.size}`;
  const notes: string[] = [];
  let comparables: Comparable[] = [];
  let source: PricingResult["source"] = "demo";

  if (ebayEnabled()) {
    try {
      comparables = await ebayComparables(query);
      source = "ebay_api";
      if (comparables.length < 5) {
        // Broaden: drop the size and model to get more matches
        const broad = `${attrs.brand} ${attrs.item_type}`;
        comparables = comparables.concat(await ebayComparables(broad));
        notes.push(`Few exact matches, so the search was widened to "${broad}".`);
      }
    } catch (e) {
      if (!demoAllowed()) throw new Error(`Couldn't reach eBay for prices (${(e as Error).message}). Try again in a minute.`);
      notes.push(`eBay lookup failed: ${(e as Error).message}. Showing demo data.`);
    }
  } else {
    if (!demoAllowed()) requireLive("Pricing");
    notes.push("Demo pricing: add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET to get live eBay comparables.");
  }
  if (source === "demo") comparables = demoComparables(attrs);

  // Remove outliers with the IQR rule
  const prices = comparables.map((c) => c.price).sort((a, b) => a - b);
  const q1 = quantile(prices, 0.25), q3 = quantile(prices, 0.75), iqr = q3 - q1;
  const kept = comparables.filter((c) => c.price >= q1 - 1.5 * iqr && c.price <= q3 + 1.5 * iqr);
  const kp = kept.map((c) => c.price).sort((a, b) => a - b);
  const median = quantile(kp, 0.5);

  // Active asking prices run above what items actually sell for, so discount them.
  const soldFactor = source === "ebay_api" ? 0.85 : 1;
  if (source === "ebay_api") notes.push("eBay's public API returns active listings, not sold ones; prices are discounted 15% to approximate sold prices.");
  const cf = CONDITION_FACTOR[attrs.condition];
  if (attrs.flaws.length) notes.push(`Flaws noted (${attrs.flaws.join(", ")}): price toward the lower end.`);
  notes.push("Vinted and Depop have no public search API. Use the links to check their prices by hand.");

  return {
    currency: comparables[0]?.currency || "GBP",
    source,
    query,
    comparables: kept.slice(0, 30),
    stats: { count: kp.length, low: quantile(kp, 0.1), median, high: quantile(kp, 0.9) },
    suggested_price: round(median * soldFactor * cf),
    quick_sale_price: round(quantile(kp, 0.25) * soldFactor * cf),
    max_price: round(quantile(kp, 0.75) * soldFactor * cf),
    manual_check_links: PLATFORMS.map((p) => ({ platform: p, url: PLATFORM_RULES[p].searchUrl(query) })),
    notes,
    checked_at: new Date().toISOString(),
  };
}

function demoComparables(a: ItemAttributes): Comparable[] {
  const base = [14, 16, 18, 18, 20, 22, 22, 24, 25, 28, 30, 45];
  return base.map((p, i) => ({
    platform: (["ebay", "vinted", "depop"] as const)[i % 3],
    title: `${a.brand} ${a.item_type} ${a.colour} (demo listing ${i + 1})`,
    price: p,
    currency: "GBP",
    condition: i % 2 ? "Pre-owned" : "Very good",
    url: PLATFORM_RULES.ebay.searchUrl(a.search_query),
    sold: i % 2 === 0,
  }));
}
