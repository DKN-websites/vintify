import { nanoid } from "nanoid";
import { db } from "./db";
import { me, uid } from "./context";
import { demoAllowed } from "./mode";
import { notify } from "./notify";
import { deleteEntry, setMoney } from "./profit";
import { ukDate } from "./profit-dates";
import { ebayEnabled, ebaySearch, estimateResale, type EbaySummary } from "./pricing";
import { isMatch } from "./relevance";
import { SITE_NAME, scoreResult, searchSite, vintedDepopEnabled } from "./market-search";

/**
 * Deal finder.
 *
 * Runs server-side on a schedule (every 30 minutes on Pro), so it needs no browser and works for
 * people who only use their phone. eBay goes through the official Browse API. Vinted and Depop
 * block server searches, so they're checked by the extension's opt-in auto-search in the user's
 * own browser (its finds land in the same Deals list). SEARCH_VINTED_DEPOP=on makes the server
 * try them too, best effort.
 */

export type DealReason = "underpriced" | "misspelt" | "poor_listing" | "new" | "price_drop";
export interface Watch { id: string; name: string; query: string; max_price: number | null; min_profit: number; include_misspellings: number; created_at: string; last_scan_at: string | null }
export interface Deal {
  id: string; watch_id: string | null; source: string; external_id: string; title: string; price: number; shipping: number;
  currency: string; url: string; image: string | null; est_resale: number; est_profit: number; score: number;
  reasons: DealReason[]; listed_at: string | null; found_at: string; status: "new" | "saved" | "dismissed" | "bought";
  was_price: number | null;              // the price before it was reduced
}

/** Postage you pay to send it on, and selling fees, when you resell. Editable assumptions. */
export const RESALE_POSTAGE = 3.5;
const resaleFee = (p: number) => p * 0.033 + 0.2; // worst case of the three platforms (Depop payment processing)

// ---------------- watches ----------------
export function listWatches(): Watch[] {
  return db.prepare("SELECT * FROM watches WHERE user_id = ? ORDER BY created_at DESC").all(uid()) as Watch[];
}
export function createWatch(w: { name?: string; query: string; max_price?: number | null; min_profit?: number; include_misspellings?: boolean }) {
  const id = nanoid(10);
  db.prepare("INSERT INTO watches (id, user_id, name, query, max_price, min_profit, include_misspellings) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    id, uid(), w.name || w.query, w.query, w.max_price ?? null, w.min_profit ?? 8, w.include_misspellings === false ? 0 : 1
  );
  return db.prepare("SELECT * FROM watches WHERE id = ? AND user_id = ?").get(id, uid()) as Watch;
}
export function deleteWatch(id: string) {
  db.prepare("DELETE FROM watches WHERE id = ? AND user_id = ?").run(id, uid());
}

// ---------------- deals ----------------
type DealRow = Omit<Deal, "reasons"> & { reasons: string };
const hydrate = (r: DealRow): Deal => ({ ...r, reasons: JSON.parse(r.reasons) });

export function listDeals(status?: Deal["status"] | "active"): Deal[] {
  const where = status === "active" ? "status IN ('new','saved')" : status ? "status = ?" : "status != 'dismissed'";
  const rows = db.prepare(`SELECT * FROM deals WHERE user_id = ? AND ${where} ORDER BY score DESC, found_at DESC LIMIT 300`).all(uid(), ...(status && status !== "active" ? [status] : [])) as DealRow[];
  return rows.map(hydrate);
}
export function setDealStatus(id: string, status: Deal["status"]) {
  db.prepare("UPDATE deals SET status = ? WHERE id = ? AND user_id = ?").run(status, id, uid());
  const r = db.prepare("SELECT * FROM deals WHERE id = ? AND user_id = ?").get(id, uid()) as DealRow | undefined;
  if (!r) return null;
  // What they paid goes straight on the Profit page. It comes off again if they change their mind before selling it.
  const kept = db.prepare("SELECT sold_price FROM money WHERE user_id = ? AND ref = ?").get(uid(), `deal:${id}`) as { sold_price: number | null } | undefined;
  if (status === "bought" && !kept) setMoney(`deal:${id}`, { name: r.title, paid: +(r.price + r.shipping).toFixed(2), bought_at: ukDate(new Date()) });
  else if (status !== "bought" && kept && kept.sold_price == null) deleteEntry(`deal:${id}`);
  return hydrate(r);
}

// ---------------- misspellings ----------------
const KNOWN: Record<string, string[]> = {
  "ralph lauren": ["ralph loren", "ralf lauren", "ralph lauran"],
  "stone island": ["stone islnd", "stoneisland", "stone iland"],
  carhartt: ["carhart", "carhartt wip", "carharrt"],
  adidas: ["addidas", "adiddas", "adidass"],
  nike: ["nkie", "nikee"],
  "the north face": ["north face", "northface", "north fase"],
  patagonia: ["patagonia", "patagonai", "patogonia"],
  "levi's": ["levis", "levies", "levi"],
  "tommy hilfiger": ["tommy hilfigger", "tommy hilfiger", "tomy hilfiger"],
  burberry: ["burbery", "burberrys", "burbury"],
  "arc'teryx": ["arcteryx", "arc teryx", "arcterix"],
  "dr. martens": ["doc martens", "dr martins", "doc martins"],
  "lacoste": ["lacost", "lacosta"],
  "barbour": ["barbor", "barbur"],
};

/** Common seller typos for the brand in a query, so we can find listings buyers never see. */
export function misspellings(query: string): string[] {
  const q = query.toLowerCase();
  for (const [brand, typos] of Object.entries(KNOWN)) {
    if (q.includes(brand)) return typos.filter((t) => t !== brand).slice(0, 3).map((t) => q.replace(brand, t));
  }
  // Fallback: drop one doubled letter or swap two letters in the first word
  const [first, ...rest] = q.split(" ");
  if (!first || first.length < 5) return [];
  const out = new Set<string>();
  const dbl = first.match(/(.)\1/);
  if (dbl) out.add(first.replace(dbl[0], dbl[1]));
  out.add(first.slice(0, 2) + first[3] + first[2] + first.slice(4));
  return [...out].slice(0, 2).map((w) => [w, ...rest].join(" "));
}

// ---------------- scoring ----------------
export function score(price: number, est: number, reasons: DealReason[]) {
  const profit = est - price - RESALE_POSTAGE - resaleFee(est);
  const margin = est ? profit / est : 0;
  // A 50% margin after all costs is an excellent flip and earns the full 70 base points
  let s = Math.round(Math.max(0, Math.min(1, margin / 0.5)) * 70);
  if (reasons.includes("misspelt")) s += 12;
  if (reasons.includes("poor_listing")) s += 8;
  if (reasons.includes("new")) s += 10;
  return { profit: +profit.toFixed(2), score: Math.min(100, s) };
}

function analyse(s: EbaySummary, brandWords: string[], viaTypo: boolean): DealReason[] {
  const r: DealReason[] = [];
  const t = s.title.toLowerCase();
  if (viaTypo || !brandWords.every((w) => t.includes(w))) r.push("misspelt");
  if ((s.additionalImages?.length ?? 0) < 2 || s.title.length < 30) r.push("poor_listing");
  if (s.itemCreationDate && Date.now() - Date.parse(s.itemCreationDate) < 24 * 3600 * 1000) r.push("new");
  return r;
}

type NewDeal = Omit<Deal, "id" | "found_at" | "status" | "was_price">;

/**
 * Saves a deal. True when it's worth telling the user about: a listing they haven't seen, or one
 * whose price has dropped by 10% or more (£1 at least) since they did. Deals they dismissed stay gone.
 */
export function insertDeal(d: NewDeal) {
  const old = db.prepare("SELECT id, price, shipping, status, reasons FROM deals WHERE user_id = ? AND external_id = ?").get(uid(), d.external_id) as { id: string; price: number; shipping: number; status: Deal["status"]; reasons: string } | undefined;
  if (old) {
    if (old.status === "dismissed" || old.status === "bought") return false;
    const drop = old.price - d.price;
    if (drop < 1 || drop < old.price * 0.1) return false;
    const reasons: DealReason[] = ["price_drop", ...d.reasons.filter((r) => r !== "new")];
    db.prepare("UPDATE deals SET price = ?, shipping = ?, was_price = ?, est_resale = ?, est_profit = ?, score = ?, reasons = ?, found_at = datetime('now') WHERE id = ?")
      .run(d.price, d.shipping, old.price, d.est_resale, d.est_profit, d.score, JSON.stringify(reasons), old.id);
    return "drop" as const;
  }
  const res = db.prepare(
    `INSERT OR IGNORE INTO deals (id, user_id, watch_id, source, external_id, title, price, shipping, currency, url, image, est_resale, est_profit, score, reasons, listed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(nanoid(10), uid(), d.watch_id, d.source, d.external_id, d.title, d.price, d.shipping, d.currency, d.url, d.image, d.est_resale, d.est_profit, d.score, JSON.stringify(d.reasons), d.listed_at);
  return res.changes > 0 && ("new" as const);
}

/** One alert per deal, and another if its price drops later. */
export const dealAlert = (kind: "new" | "drop", d: { external_id: string; price: number; est_profit: number; title: string }) => ({
  title: `${kind === "drop" ? "Price drop, " : ""}£${d.est_profit.toFixed(0)} profit: ${d.title.slice(0, 60)}`,
  key: kind === "drop" ? `deal:${d.external_id}:${d.price}` : `deal:${d.external_id}`,
});

/** Background scans look for misspelt brands every 3 hours rather than every time: they're most of the eBay calls, which all customers share. */
const typoScans = new Map<string, number>();
function typosDue(w: Watch, background: boolean) {
  if (background && Date.now() - (typoScans.get(w.id) ?? 0) < 3 * 3600_000 - 60_000) return false;
  typoScans.set(w.id, Date.now());
  return true;
}

export async function scanWatch(w: Watch, background = false): Promise<{ found: number; notes: string[] }> {
  const notes: string[] = [];
  const found: NewDeal[] = [];

  if (!ebayEnabled() && !demoAllowed()) {
    notes.push(me().is_admin
      ? "The deal finder needs eBay keys: add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET in Railway. Your search is saved and will run once they're in."
      : "The deal finder isn't switched on yet. Your search is saved and will run once it is.");
  } else if (!ebayEnabled()) {
    found.push(...demoDeals(w));
    notes.push("Demo deals: add your eBay keys to scan live listings.");
  } else {
    const est = await estimateResale(w.query);
    if (!est.value) {
      notes.push(`Not enough comparables to value "${w.query}". Try a broader search.`);
    } else {
      const brandWords = w.query.toLowerCase().split(" ").slice(0, 1);
      const queries: [string, boolean][] = [[w.query, false], ...(w.include_misspellings && typosDue(w, background) ? misspellings(w.query).map((q) => [q, true] as [string, boolean]) : [])];
      const maxPrice = w.max_price ?? Math.floor(est.value * 0.7);
      for (const [q, typo] of queries) {
        const results = await ebaySearch(q, { sort: "newlyListed", maxPrice, limit: 50 });
        for (const s of results) {
          if (!s.price) continue;
          const price = parseFloat(s.price.value);
          const shipping = parseFloat(s.shippingOptions?.[0]?.shippingCost?.value ?? "0");
          if (!isMatch(q, s.title)) continue; // a different kind of item
          const reasons = analyse(s, brandWords, typo);
          const { profit, score: sc } = score(price + shipping, est.value, reasons);
          if (profit < w.min_profit) continue;
          if (price + shipping < est.value * 0.7) reasons.unshift("underpriced");
          found.push({
            watch_id: w.id, source: "ebay", external_id: `ebay:${s.itemId}`, title: s.title, price, shipping,
            currency: s.price.currency, url: s.itemWebUrl, image: s.image?.imageUrl ?? null,
            est_resale: +est.value.toFixed(2), est_profit: profit, score: sc, reasons, listed_at: s.itemCreationDate ?? null,
          });
        }
      }
      // Vinted: newest listings for the same search, scored against the same eBay resale value.
      if (vintedDepopEnabled()) {
        for (const site of ["vinted"] as const) {
          try {
            for (const raw of await searchSite(site, w.query, maxPrice)) {
              if (raw.price > maxPrice || !isMatch(w.query, raw.title, raw.brand)) continue;
              const r = scoreResult(raw, est.value, w.query);
              if (r.est_profit < w.min_profit) continue;
              found.push({
                watch_id: w.id, source: site, external_id: r.id, title: r.title, price: r.price, shipping: r.shipping + r.buyer_fee,
                currency: r.currency, url: r.url, image: r.image, est_resale: r.est_resale, est_profit: r.est_profit, score: r.score, reasons: r.reasons, listed_at: r.listed_at,
              });
            }
          } catch (e) {
            notes.push(`${SITE_NAME[site]} couldn't be searched this time (${(e as Error).message.split(".")[0]}).`);
          }
        }
      }
    }
  }

  let added = 0, alerted = 0;
  for (const d of found) {
    const kind = insertDeal(d);
    if (kind) {
      added++;
      if (d.score >= 60) {
        alerted++;
        const site = SITE_NAME[d.source as keyof typeof SITE_NAME] ?? "eBay";
        const a = dealAlert(kind, d);
        notify("deal", a.title, `£${(d.price + d.shipping).toFixed(2)} on ${site}, resells for about £${d.est_resale.toFixed(0)}. Found by “${w.name}”.`, `/deals?focus=${encodeURIComponent(d.external_id)}`, a.key);
      }
    }
  }
  // Smaller finds get one summary per scan instead of a notification each.
  if (added > alerted)
    notify("deal", `${added - alerted} new listing${added - alerted === 1 ? "" : "s"} for “${w.name}”`, "New matches that clear your minimum profit.", "/deals", `watchsum:${w.id}:${new Date().toISOString().slice(0, 16)}`);
  db.prepare("UPDATE watches SET last_scan_at = datetime('now') WHERE id = ? AND user_id = ?").run(w.id, uid());
  return { found: added, notes };
}

export async function scanAll(background = false) {
  let total = 0;
  for (const w of listWatches()) {
    try {
      total += (await scanWatch(w, background)).found;
    } catch (e) {
      notify("system", `Deal scan failed for “${w.name}”`, (e as Error).message, "/deals", `scanfail:${w.id}:${new Date().toISOString().slice(0, 13)}`);
    }
  }
  return total;
}

// ---------------- demo ----------------
function demoDeals(w: Watch): NewDeal[] {
  const base = 40 + (w.query.length % 5) * 8;
  const variants: [string, number, DealReason[]][] = [
    [`${w.query} - great condition`, 0.3, ["underpriced", "new"]],
    [misspellings(w.query)[0] ? `${misspellings(w.query)[0]} vintage` : `${w.query} vintage`, 0.36, ["misspelt", "underpriced"]],
    [`${w.query.split(" ")[0]} top`, 0.55, ["poor_listing"]],
    [`${w.query} size L bundle`, 0.6, ["new"]],
  ];
  const hour = new Date().toISOString().slice(0, 13);
  return variants.map(([title, f, reasons], i) => {
    const price = +(base * f).toFixed(2);
    const { profit, score: sc } = score(price + 3.2, base * 0.85, reasons);
    return {
      watch_id: w.id, source: "demo", external_id: `demo:${w.id}:${hour}:${i}`, title, price, shipping: 3.2, currency: "GBP",
      url: `https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(w.query)}&_sop=10`, image: null,
      est_resale: +(base * 0.85).toFixed(2), est_profit: profit, score: sc, reasons, listed_at: new Date(Date.now() - i * 3.6e6).toISOString(),
    };
  });
}
