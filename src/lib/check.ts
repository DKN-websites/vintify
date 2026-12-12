import fs from "fs";
import path from "path";
import sharp from "sharp";
import { nanoid } from "nanoid";
import { checkPhotos, type CheckResult, type ListingText } from "./ai";
import { db, UPLOAD_DIR } from "./db";
import { uid } from "./context";
import { RESALE_POSTAGE } from "./deals";
import { ebayEnabled, estimateResale } from "./pricing";

export type Source = "vinted" | "depop" | "ebay" | "other";

/** What the buyer pays on top of the price. Vinted adds Buyer Protection: £0.70 + 5% of the price. */
export const buyerFee = (price: number, source: Source) => (source === "vinted" ? 0.7 + price * 0.05 : 0);
/** Worst-case seller fee across the three platforms when you resell (Depop payment processing). */
const sellFee = (p: number) => p * 0.033 + 0.2;
const TARGET_PROFIT = 8;

export interface WorthIt {
  verdict: "worth_it" | "maybe" | "skip" | "no_price";
  reason: string;
  resale: number;
  resale_source: "ebay" | "ai";
  comparables: number;
  cost: number | null;          // price + postage + buyer fee
  profit: number | null;        // after resale postage and fees
  max_buy: number;              // highest asking price that still leaves £8 profit
}

export async function runCheck(images: Buffer[], input: { price: number | null; postage: number; source: Source; listing?: ListingText }): Promise<{ check: CheckResult; worth: WorthIt }> {
  const check = await checkPhotos(images, { ...input.listing, price: input.price });

  // Prefer real eBay sold-style comparables when eBay is connected; otherwise use the AI's estimate.
  let resale = check.resale.typical, resale_source: WorthIt["resale_source"] = "ai", comparables = 0;
  if (ebayEnabled() && check.search_query) {
    const est = await estimateResale(check.search_query).catch(() => ({ value: 0, count: 0 }));
    if (est.value && est.count >= 3) { resale = est.value; resale_source = "ebay"; comparables = est.count; }
  }
  resale = +resale.toFixed(2);

  const net = resale - RESALE_POSTAGE - sellFee(resale);                  // what you'd pocket when it sells
  const room = net - TARGET_PROFIT - input.postage;                        // spend left for price + buyer fee
  const max_buy = Math.max(0, input.source === "vinted" ? (room - 0.7) / 1.05 : room);
  const risk = check.authenticity.applies ? check.authenticity.fake_risk : 0;

  let worth: WorthIt;
  if (input.price == null) {
    worth = { verdict: "no_price", reason: max_buy > 0 ? `Worth buying at £${max_buy.toFixed(2)} or less.` : "Hard to make money on this one at any price.", resale, resale_source, comparables, cost: null, profit: null, max_buy: +max_buy.toFixed(2) };
  } else {
    const cost = input.price + input.postage + buyerFee(input.price, input.source);
    const profit = net - cost;
    let verdict: WorthIt["verdict"], reason: string;
    if (risk >= 60) { verdict = "skip"; reason = "The Fakeometer is too high. Fakes are hard to resell and can get your account flagged."; }
    else if (profit >= TARGET_PROFIT && risk < 40) { verdict = "worth_it"; reason = `About £${profit.toFixed(2)} profit after all fees and postage.`; }
    else if (profit >= 3) { verdict = "maybe"; reason = risk >= 40 ? `Some profit (£${profit.toFixed(2)}), but ask the seller for more photos first.` : `Only about £${profit.toFixed(2)} profit. Offer lower: aim for £${max_buy.toFixed(2)} or less.`; }
    else { verdict = "skip"; reason = profit < 0 ? `You'd lose about £${Math.abs(profit).toFixed(2)} after fees and postage.` : `Only about £${profit.toFixed(2)} profit. Not worth the effort at this price.`; }
    worth = { verdict, reason, resale, resale_source, comparables, cost: +cost.toFixed(2), profit: +profit.toFixed(2), max_buy: +max_buy.toFixed(2) };
  }
  return { check, worth };
}

// ---------------- saved reports ----------------
export interface SavedCheck {
  id: string; created_at: string; source: Source; url: string | null; title: string | null; description: string | null; details: string | null;
  price: number | null; postage: number | null; photos: string[]; check: CheckResult; worth: WorthIt;
}
type CheckRow = Omit<SavedCheck, "photos" | "check" | "worth"> & { photos: string; result: string };
const hydrate = (r: CheckRow): SavedCheck => ({ ...r, photos: JSON.parse(r.photos), ...JSON.parse(r.result) });

/** Saves a report with small copies of the photos (max 6, 900px) so it can be opened again later. */
export async function saveCheck(images: Buffer[], input: { source: Source; url?: string | null; price: number | null; postage: number; listing?: ListingText }, result: { check: CheckResult; worth: WorthIt }): Promise<string> {
  const id = nanoid(10);
  const photos: string[] = [];
  for (const [i, img] of images.slice(0, 6).entries()) {
    const name = `chk_${id}_${i}_${nanoid(6)}.jpg`;
    try {
      await sharp(img).rotate().resize(900, 900, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toFile(path.join(UPLOAD_DIR, name));
      photos.push(name);
    } catch { /* skip unreadable images */ }
  }
  db.prepare(`INSERT INTO checks (id, user_id, source, url, title, description, details, price, postage, photos, result) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
    id, uid(), input.source, input.url ?? null, input.listing?.title?.slice(0, 300) ?? null, input.listing?.description?.slice(0, 5000) ?? null,
    input.listing?.details?.slice(0, 2000) ?? null, input.price, input.postage, JSON.stringify(photos), JSON.stringify(result),
  );
  return id;
}
export function getCheck(id: string): SavedCheck | null {
  const r = db.prepare("SELECT * FROM checks WHERE id = ? AND user_id = ?").get(id, uid()) as CheckRow | undefined;
  return r ? hydrate(r) : null;
}
export function listChecks(limit = 12): SavedCheck[] {
  return (db.prepare("SELECT * FROM checks WHERE user_id = ? ORDER BY created_at DESC LIMIT ?").all(uid(), limit) as CheckRow[]).map(hydrate);
}
export function deleteCheck(id: string) {
  const c = getCheck(id);
  if (!c) return false;
  for (const p of c.photos) fs.rmSync(path.join(UPLOAD_DIR, p), { force: true });
  db.prepare("DELETE FROM checks WHERE id = ? AND user_id = ?").run(id, uid());
  return true;
}
