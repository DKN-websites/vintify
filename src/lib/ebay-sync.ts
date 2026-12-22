import { db, getSetting, setSetting } from "./db";
import { uid } from "./context";
import { endListing, recentSales, sellConnected } from "./ebay";
import { getItem, setPlatformStatus } from "./items";
import { notify } from "./notify";

/** external_id for eBay listings is "offerId:listingId". */
export const parseEbayId = (ext: string | null) => {
  const [offerId, listingId] = (ext ?? "").split(":");
  return { offerId: offerId || null, listingId: listingId || null };
};

/** Polls eBay orders; any Vintify item that sold is marked sold, which flags its other listings. */
export async function syncEbaySales() {
  if (!sellConnected()) return 0;
  const since = getSetting("ebay_sales_since") ?? new Date(Date.now() - 2 * 86400_000).toISOString();
  const started = new Date().toISOString();
  const lines = await recentSales(since);
  // Listings posted by hand are matched by the link the seller pasted in. Business accounts only, like posting.
  const byLink = getSetting("ebay_account_type") !== "INDIVIDUAL";
  let n = 0;
  for (const l of lines) {
    const row = (l.sku && (db.prepare("SELECT id FROM items WHERE id = ? AND user_id = ?").get(l.sku, uid()) as { id: string } | undefined)) ||
      (db.prepare("SELECT pl.item_id id FROM platform_listings pl JOIN items i ON i.id = pl.item_id WHERE i.user_id = ? AND pl.platform = 'ebay' AND pl.external_id LIKE ?").get(uid(), `%:${l.legacyItemId}`) as { id: string } | undefined) ||
      (byLink && l.legacyItemId ? (db.prepare("SELECT pl.item_id id FROM platform_listings pl JOIN items i ON i.id = pl.item_id WHERE i.user_id = ? AND pl.platform = 'ebay' AND pl.url LIKE ?").get(uid(), `%/itm/%${l.legacyItemId}%`) as { id: string } | undefined) : undefined);
    if (!row) continue;
    const item = getItem(row.id);
    if (!item || item.status === "sold") continue;
    setPlatformStatus(item.id, "ebay", "sold", null, null, Number(l.total) || null);
    notify("sale", `Sold on eBay: ${l.title.slice(0, 60)}`, `£${l.total}${l.buyer ? ` to ${l.buyer}` : ""}. Any Vinted or Depop listings for it are flagged to remove now.`, `/items/${item.id}`, `ebaysale:${l.orderId}:${l.legacyItemId}`);
    n++;
  }
  setSetting("ebay_sales_since", new Date(Date.parse(started) - 10 * 60_000).toISOString());
  return n;
}

/** When an item sells somewhere else, end its eBay listing automatically. */
export async function autoEndEbay(itemId: string) {
  const item = getItem(itemId);
  const l = item?.platform_listings.find((x) => x.platform === "ebay");
  if (!item || !l || l.status !== "needs_delist" || !sellConnected()) return false;
  const { offerId } = parseEbayId(l.external_id);
  if (!offerId) return false;
  try {
    await endListing(offerId);
    db.prepare("UPDATE platform_listings SET status = 'delisted', updated_at = datetime('now') WHERE item_id = ? AND platform = 'ebay'").run(itemId);
    notify("system", `Ended on eBay automatically`, `${item.attributes?.brand ?? ""} ${item.attributes?.item_type ?? "Item"} sold on ${item.sold_platform}, so Vintify ended the eBay listing.`, `/items/${itemId}`, `autoend:${itemId}`);
    return true;
  } catch (e) {
    notify("system", "Couldn't end the eBay listing automatically", `${(e as Error).message} Please end it in eBay yourself.`, `/items/${itemId}`, `autoendfail:${itemId}`);
    return false;
  }
}
