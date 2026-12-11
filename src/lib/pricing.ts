import { PLATFORM_RULES } from "./platforms";
import { PLATFORMS, type Comparable, type ItemAttributes, type PricingResult } from "./types";

import { demoAllowed, requireLive } from "./mode";

export const EBAY_ENV = process.env.EBAY_ENV === "sandbox" ? "api.sandbox.ebay.com" : "api.ebay.com";
export const MARKETPLACE = process.env.EBAY_MARKETPLACE_ID || "EBAY_GB";

export function ebayEnabled() {
  return Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);
}

let token: { value: string; expires: number } | null = null;
export async function ebayToken() {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const basic = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(`https://${EBAY_ENV}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: "https://api.ebay.com/oauth/api_scope" }),
  });
  if (!res.ok) throw new Error(`eBay auth failed (${res.status})`);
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
  if (res.status === 429) throw new Error("eBay rate limit reached; try again later");
  if (!res.ok) throw new Error(`eBay search failed (${res.status})`);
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
export async function estimateResale(q: string): Promise<{ value: number; count: number }> {
  const prices = (await ebayComparables(q)).map((c) => c.price).sort((a, b) => a - b);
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
