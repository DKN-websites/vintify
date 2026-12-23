import { nanoid } from "nanoid";
import { db, getSetting } from "./db";
import { uid } from "./context";
import { PLATFORM_RULES } from "./platforms";
import { ukDate } from "./profit-dates";
import type { Platform } from "./types";

/**
 * The profit tracker: what the seller paid, what it sold for, and what was left.
 *
 * Sales come from where they already are: items made in Vintify, and listings read from the seller's own page.
 * The `money` table adds what only the seller knows (what they paid, fees and postage). It also holds things
 * they typed in themselves, and deals they bought. `ref` says which: item:<id>, page:<id>, own:<id> or deal:<id>.
 */
export type SoldOn = Platform | "other";
export interface MoneyRow {
  ref: string; name: string | null; paid: number | null; costs: number | null; bought_at: string | null;
  sold_price: number | null; sold_on: SoldOn | null; sold_at: string | null; created_at: string;
}
export interface ProfitRow {
  ref: string; name: string; image: string | null; href: string | null;
  paid: number | null; boughtAt: string | null;
  sold: boolean; soldPrice: number | null; soldOn: SoldOn | null; soldAt: string | null;
  costs: number; costsGuessed: boolean;       // fees and postage. Guessed from the site's fees until the seller says.
  profit: number | null;                      // null until it has sold and we know what was paid
  own: boolean;                               // only exists on the Profit page, so it can be deleted there
}
/** What the seller can change. Anything left out stays as it is. */
export type MoneyPatch = Partial<Pick<MoneyRow, "name" | "paid" | "costs" | "bought_at" | "sold_price" | "sold_on" | "sold_at">>;

const FIELDS = ["name", "paid", "costs", "bought_at", "sold_price", "sold_on", "sold_at"] as const;
const isOwn = (ref: string) => ref.startsWith("own:") || ref.startsWith("deal:");
const round = (n: number) => +n.toFixed(2);

/** The site's usual fee. eBay charges private sellers nothing, so it only counts for accounts not known to be private. */
export function usualFee(site: SoldOn | null, price: number) {
  if (!site || site === "other" || !price) return 0;
  if (site === "ebay" && getSetting("ebay_account_type") === "INDIVIDUAL") return 0;
  return PLATFORM_RULES[site].feeEstimate(price);
}

/** Adds or changes what's known about one thing. */
export function setMoney(ref: string, patch: MoneyPatch) {
  db.prepare("INSERT OR IGNORE INTO money (user_id, ref) VALUES (?, ?)").run(uid(), ref);
  const keys = FIELDS.filter((k) => patch[k] !== undefined);
  if (keys.length) db.prepare(`UPDATE money SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE user_id = ? AND ref = ?`).run(...keys.map((k) => patch[k]), uid(), ref);
}

const moneyRows = () => new Map((db.prepare("SELECT * FROM money WHERE user_id = ?").all(uid()) as MoneyRow[]).map((r) => [r.ref, r]));
/** What was paid for each thing, by ref. */
export const paidByRef = () => new Map([...moneyRows()].map(([ref, r]) => [ref, r.paid]));

type ItemRow = { id: string; created_at: string; status: string; attributes: string | null; pricing: string | null; sold_platform: Platform | null; sold_price: number | null; sold_at: string | null; photo: string | null };
type PageRow = { id: string; item_id: string | null; platform: Platform; title: string; image: string | null; price: number; status: string; ask: number; sold_at: string | null; first_seen: string };

export function listProfit(): ProfitRow[] {
  const money = moneyRows();
  const row = (ref: string, base: { name: string; image: string | null; href: string | null; sold: boolean; soldPrice: number | null; soldOn: SoldOn | null; soldAt: string | null }): ProfitRow => {
    const m = money.get(ref);
    const costs = !base.sold ? 0 : m?.costs ?? round(usualFee(base.soldOn, base.soldPrice ?? 0));
    const paid = m?.paid ?? null;
    return {
      ref, ...base, soldAt: base.soldAt && ukDate(base.soldAt), paid, boughtAt: m?.bought_at ?? null, costs, costsGuessed: base.sold && m?.costs == null && costs > 0,
      profit: base.sold && paid != null && base.soldPrice != null ? round(base.soldPrice - costs - paid) : null, own: isOwn(ref),
    };
  };

  const items = db.prepare(`SELECT id, created_at, status, attributes, pricing, sold_platform, sold_price, sold_at,
    (SELECT COALESCE(enhanced_file, original_file) FROM photos WHERE item_id = items.id ORDER BY position LIMIT 1) photo
    FROM items WHERE user_id = ? ORDER BY created_at DESC`).all(uid()) as ItemRow[];
  const rows = items.map((i) => {
    const a = i.attributes ? (JSON.parse(i.attributes) as { brand: string; item_type: string }) : null;
    const sold = i.status === "sold";
    return row(`item:${i.id}`, {
      name: (a && `${a.brand} ${a.item_type}`.trim()) || "Item with no details yet", image: i.photo && `/api/files/${i.photo}`, href: `/items/${i.id}`, sold,
      soldPrice: sold ? i.sold_price ?? (i.pricing ? (JSON.parse(i.pricing) as { suggested_price: number }).suggested_price : null) : null,
      soldOn: sold ? i.sold_platform : null, soldAt: sold ? i.sold_at ?? i.created_at : null,
    });
  });

  // Listings from the seller's own page that aren't also an item. Ones already sold when Vintify first saw the page have no date.
  const mine = new Set(items.map((i) => i.id));
  const pages = db.prepare("SELECT id, item_id, platform, title, image, price, status, ask, sold_at, first_seen FROM page_listings WHERE user_id = ? AND (status = 'live' OR (status = 'sold' AND ask = 0 AND sold_at IS NOT NULL)) ORDER BY pos").all(uid()) as PageRow[];
  for (const p of pages) {
    if (p.item_id && mine.has(p.item_id)) continue;
    const sold = p.status === "sold";
    rows.push(row(`page:${p.id}`, { name: p.title, image: p.image, href: null, sold, soldPrice: sold ? p.price : null, soldOn: sold ? p.platform : null, soldAt: sold ? p.sold_at : null }));
  }

  for (const m of money.values()) {
    if (!isOwn(m.ref)) continue;
    const sold = m.sold_price != null;
    rows.push(row(m.ref, { name: m.name ?? "Something you sold", image: null, href: null, sold, soldPrice: m.sold_price, soldOn: sold ? m.sold_on ?? "other" : null, soldAt: sold ? m.sold_at ?? m.created_at : null }));
  }
  return rows.sort((a, b) => (b.soldAt ?? "").localeCompare(a.soldAt ?? ""));
}

/** Adds something that isn't in Vintify. */
export function addEntry(patch: MoneyPatch & { name: string }) {
  const ref = `own:${nanoid(10)}`;
  setMoney(ref, patch);
  return ref;
}

/** Saves the seller's changes. A sale's price and date live with the item or listing it belongs to. False if it isn't theirs. */
export const editEntry = db.transaction((ref: string, patch: MoneyPatch): boolean => {
  const [kind, id] = ref.split(":");
  if (isOwn(ref)) {
    if (!db.prepare("SELECT 1 FROM money WHERE user_id = ? AND ref = ?").get(uid(), ref)) return false;
    setMoney(ref, patch);
    return true;
  }
  if (kind !== "item" && kind !== "page") return false;
  const table = kind === "item" ? "items" : "page_listings";
  const found = db.prepare(`SELECT status, sold_at FROM ${table} WHERE id = ? AND user_id = ?`).get(id, uid()) as { status: string; sold_at: string | null } | undefined;
  if (!found) return false;
  setMoney(ref, { paid: patch.paid, costs: patch.costs, bought_at: patch.bought_at });
  if (found.status === "sold") {
    if (patch.sold_price != null) db.prepare(`UPDATE ${table} SET ${kind === "item" ? "sold_price" : "price"} = ? WHERE id = ?`).run(patch.sold_price, id);
    // Kept at midday so it's the same date in UK time. The exact time stays if the date wasn't changed.
    if (patch.sold_at && patch.sold_at !== (found.sold_at && ukDate(found.sold_at))) db.prepare(`UPDATE ${table} SET sold_at = ? WHERE id = ?`).run(`${patch.sold_at} 12:00:00`, id);
  }
  return true;
});

export function deleteEntry(ref: string) {
  return isOwn(ref) && db.prepare("DELETE FROM money WHERE user_id = ? AND ref = ?").run(uid(), ref).changes > 0;
}

/** Before an item is deleted: a sale stays on the Profit page as an entry of its own, so the records are still complete. */
export function keepSale(itemId: string) {
  const ref = `item:${itemId}`;
  const r = listProfit().find((x) => x.ref === ref);
  if (r?.sold) setMoney(`own:${itemId}`, { name: r.name, paid: r.paid, costs: r.costsGuessed ? null : r.costs, bought_at: r.boughtAt, sold_price: r.soldPrice ?? 0, sold_on: r.soldOn, sold_at: r.soldAt });
  db.prepare("DELETE FROM money WHERE user_id = ? AND ref = ?").run(uid(), ref);
}

// ---------------- download ----------------
const SITE: Record<SoldOn, string> = { vinted: "Vinted", ebay: "eBay", depop: "Depop", other: "Somewhere else" };
/** Quoted for a spreadsheet. A name that starts like a formula gets an apostrophe, so the spreadsheet shows it and doesn't run it. */
const cell = (v: string | number | null) => (v == null ? "" : typeof v === "number" ? v.toFixed(2) : `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`);

export function profitCsv() {
  const head = ["Name", "Bought on", "Paid", "Sold on", "Where", "Sold for", "Fees and postage", "Fees are a guess", "Profit"];
  const lines = listProfit().map((r) => [r.name, r.boughtAt, r.paid, r.soldAt, r.soldOn && SITE[r.soldOn], r.soldPrice, r.sold ? r.costs : null, r.costsGuessed ? "Yes" : null, r.profit].map(cell).join(","));
  return "\uFEFF" + [head.map(cell).join(","), ...lines].join("\r\n") + "\r\n"; // the first character tells Excel it's UTF-8, for the £ sign
}
