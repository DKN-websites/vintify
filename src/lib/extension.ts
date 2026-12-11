import crypto from "crypto";
import { getSetting, setSetting, db } from "./db";
import { uid } from "./context";
import { demoAllowed, requireLive } from "./mode";
import { getUser, type User } from "./users";
import { getItem, listItems, setPlatformStatus, type Item } from "./items";
import { autoEndEbay } from "./ebay-sync";
import { ebayEnabled, estimateResale } from "./pricing";
import { insertDeal, score, type DealReason } from "./deals";
import { notify } from "./notify";
import { absUrl } from "./url";
import type { Condition, Platform } from "./types";

/**
 * Backend for the Vintify browser extension.
 *
 * Everything here is triggered by the seller clicking a button in their own browser, on a page
 * they opened themselves. The extension never opens hidden tabs, never posts for them, and never
 * crawls Vinted or Depop: it only reads the page that is already on screen.
 */

export type ExtPlatform = "vinted" | "depop";
export const isExtPlatform = (p: unknown): p is ExtPlatform => p === "vinted" || p === "depop";

// ---------------- key ----------------
const KEY_SETTING = "extension_key_hash";
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

/** Creates a new key (replacing any old one) and returns it. Only the hash is stored. */
export function newExtensionKey() {
  const key = `vfy_${crypto.randomBytes(24).toString("base64url")}`;
  setSetting(KEY_SETTING, sha(key));
  setSetting("extension_key_created", new Date().toISOString());
  return key;
}
export function revokeExtensionKey() {
  setSetting(KEY_SETTING, null);
  setSetting("extension_key_created", null);
}
export const extensionKeyInfo = () => ({ exists: !!getSetting(KEY_SETTING), created: getSetting("extension_key_created") });

/** The user whose extension key is on the request, or null. */
export function userForExtKey(req: Request): User | null {
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!got.startsWith("vfy_")) return null;
  const row = db.prepare("SELECT user_id FROM user_settings WHERE key = ? AND value = ?").get(KEY_SETTING, sha(got)) as { user_id: string } | undefined;
  return row ? getUser(row.user_id) : null;
}

// ---------------- listings for the sell page ----------------
const CONDITION_LABEL: Record<ExtPlatform, Record<Condition, string>> = {
  vinted: { new_with_tags: "New with tags", new_without_tags: "New without tags", very_good: "Very good", good: "Good", satisfactory: "Satisfactory" },
  depop: { new_with_tags: "Brand new", new_without_tags: "Like new", very_good: "Used - Excellent", good: "Used - Good", satisfactory: "Used - Fair" },
};

export function itemName(i: Item) {
  return i.attributes ? `${i.attributes.brand} ${i.attributes.item_type}`.trim() : "Untitled item";
}

export function itemsForSellPage(req: Request, platform: ExtPlatform) {
  return listItems()
    .filter((i) => i.status !== "sold" && i.listings?.some((l) => l.platform === platform))
    .map((i) => {
      const l = i.listings!.find((x) => x.platform === platform)!;
      const a = i.attributes;
      const onPlatform = i.platform_listings.find((p) => p.platform === platform);
      const tags = (l.hashtags ?? []).map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
      return {
        id: i.id,
        name: itemName(i),
        title: l.title,
        description: platform === "depop" && tags && !l.description.includes("#") ? `${l.description}\n\n${tags}` : l.description,
        price: l.price,
        brand: a?.brand ?? l.fields?.Brand ?? "",
        size: a?.size ?? l.fields?.Size ?? "",
        colour: a?.colour ?? l.fields?.Colour ?? "",
        material: a?.material ?? "",
        category: l.fields?.Category ?? a?.category ?? "",
        condition: a ? CONDITION_LABEL[platform][a.condition] : l.fields?.Condition ?? "",
        parcel: l.fields?.["Parcel size"] ?? "",
        photos: i.photos.map((p) => absUrl(req, `/api/files/${p.enhanced_file ?? p.original_file}`).toString()),
        thumb: i.photos[0] ? absUrl(req, `/api/files/${i.photos[0].enhanced_file ?? i.photos[0].original_file}`).toString() : null,
        live: onPlatform?.status === "live",
      };
    });
}

export function markListed(id: string, platform: ExtPlatform, url?: string | null) {
  return setPlatformStatus(id, platform, "listed", url ?? null, url ? idFromUrl(platform, url) : null);
}

// ---------------- deal scoring of the search page on screen ----------------
export interface SeenListing { id: string; title: string; price: number; url: string; image?: string | null; brand?: string | null; size?: string | null }

const estCache = new Map<string, { at: number; value: number; count: number }>();
const EST_TTL = 6 * 3600 * 1000;

/** A search phrase that finds comparables: brand plus the first meaningful words of the title. */
export function queryFor(l: SeenListing) {
  const words = l.title.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/)
    .filter((w) => w && !["size", "uk", "mens", "womens", "men's", "women's", "vintage", "the", "and", "with"].includes(w) && !/^\d+$/.test(w));
  const brand = (l.brand ?? "").toLowerCase().trim();
  const q = [brand, ...words.filter((w) => !brand.includes(w))].filter(Boolean).slice(0, 5).join(" ");
  return q || l.title.slice(0, 40);
}

/** Stable pseudo-random number in [0,1) so demo scores don't jump around on every click. */
const hash01 = (s: string) => parseInt(sha(s).slice(0, 8), 16) / 0xffffffff;

async function resaleFor(q: string, price: number): Promise<{ value: number; count: number; demo: boolean }> {
  if (!ebayEnabled()) {
    if (!demoAllowed()) requireLive("Deal scoring");
    return { value: +(price * (1.1 + hash01(q) * 1.8)).toFixed(2), count: 0, demo: true };
  }
  const hit = estCache.get(q);
  if (hit && Date.now() - hit.at < EST_TTL) return { ...hit, demo: false };
  const est = await estimateResale(q);
  estCache.set(q, { at: Date.now(), ...est });
  return { ...est, demo: false };
}

function reasonsFor(l: SeenListing, price: number, est: number): DealReason[] {
  const r: DealReason[] = [];
  if (est && price < est * 0.7) r.push("underpriced");
  if (l.title.trim().length < 20) r.push("poor_listing");
  return r;
}

export async function scoreListings(platform: ExtPlatform, listings: SeenListing[]) {
  const unique = listings.filter((l) => l.title && l.price > 0).slice(0, 60);
  const queries = [...new Set(unique.map(queryFor))].slice(0, 25); // caps eBay calls per click
  const out = [];
  for (const l of unique) {
    const q = queryFor(l);
    if (!queries.includes(q)) continue;
    const est = await resaleFor(q, l.price);
    if (!est.value) { out.push({ id: l.id, query: q, est_resale: 0, profit: 0, score: 0, reasons: [] as DealReason[], demo: est.demo, note: "Not enough sales data" }); continue; }
    const reasons = reasonsFor(l, l.price, est.value);
    const s = score(l.price, est.value, reasons);
    out.push({ id: l.id, query: q, est_resale: +est.value.toFixed(2), profit: s.profit, score: s.score, reasons, demo: est.demo });
  }
  return { platform, results: out };
}

export async function saveDeal(platform: ExtPlatform, l: SeenListing) {
  const q = queryFor(l);
  const est = await resaleFor(q, l.price);
  const reasons = reasonsFor(l, l.price, est.value);
  const s = score(l.price, est.value, reasons);
  const externalId = `${platform}:${l.id}`;
  insertDeal({
    watch_id: null, source: platform, external_id: externalId, title: l.title, price: l.price, shipping: 0, currency: "GBP",
    url: l.url, image: l.image ?? null, est_resale: +est.value.toFixed(2), est_profit: s.profit, score: s.score, reasons, listed_at: null,
  });
  db.prepare("UPDATE deals SET status = 'saved' WHERE external_id = ? AND user_id = ?").run(externalId, uid());
  return { saved: true, external_id: externalId, profit: s.profit, score: s.score };
}

// ---------------- sold detection on the seller's own sales page ----------------
export interface SoldEntry { title: string; url?: string | null; id?: string | null }

/** Pulls the listing id out of a Vinted (/items/123-...) or Depop (/products/slug/) URL. */
export function idFromUrl(platform: ExtPlatform, url: string) {
  try {
    const p = new URL(url).pathname;
    const m = platform === "vinted" ? p.match(/\/items\/(\d+)/) : p.match(/\/products\/([^/]+)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const tokens = (s: string) => new Set(norm(s).split(" ").filter((w) => w.length > 1));
function similarity(a: string, b: string) {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}

/** Matches sold entries on screen to Vintify items. Nothing is changed until the seller confirms. */
export function matchSold(platform: ExtPlatform, entries: SoldEntry[]) {
  const items = listItems();
  return entries.slice(0, 100).map((e, index) => {
    const extId = e.id || (e.url ? idFromUrl(platform, e.url) : null);
    let best: { item: Item; confidence: number } | null = null;
    for (const i of items) {
      const pl = i.platform_listings.find((p) => p.platform === platform);
      if (extId && pl?.external_id === extId) { best = { item: i, confidence: 1 }; break; }
      const draft = i.listings?.find((l) => l.platform === platform)?.title ?? "";
      const c = Math.max(similarity(e.title, draft), similarity(e.title, itemName(i)) * 0.9);
      if (c >= 0.6 && (!best || c > best.confidence)) best = { item: i, confidence: +c.toFixed(2) };
    }
    if (!best) return { index, title: e.title, match: null };
    const i = best.item;
    return {
      index, title: e.title,
      match: {
        id: i.id, name: itemName(i), confidence: best.confidence,
        already_sold: i.status === "sold",
        live_elsewhere: i.platform_listings.filter((p) => p.platform !== platform && p.status === "live").map((p) => p.platform),
      },
    };
  });
}

export async function confirmSold(platform: ExtPlatform, ids: string[]) {
  const done = [];
  for (const id of ids.slice(0, 50)) {
    const item = getItem(id);
    if (!item || item.status === "sold") continue;
    setPlatformStatus(id, platform as Platform, "sold");
    const endedOnEbay = await autoEndEbay(id);
    done.push({ id, name: itemName(item), endedOnEbay });
  }
  if (done.length && !done.some((d) => d.endedOnEbay))
    notify("system", `Synced ${done.length} sale${done.length > 1 ? "s" : ""} from ${platform === "vinted" ? "Vinted" : "Depop"}`, done.map((d) => d.name).join(", "), "/inventory?status=sold", `extsold:${platform}:${ids.sort().join(",")}`);
  return done;
}
