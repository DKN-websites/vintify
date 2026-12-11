import { db } from "./db";
import { scanAll } from "./deals";
import { notify } from "./notify";

export const STALE_DAYS = Number(process.env.VINTIFY_STALE_DAYS || 14);

/** Flags listings that have been live for a while so the seller can refresh or relist them. */
export function checkStaleListings() {
  const rows = db.prepare(
    `SELECT pl.item_id, pl.platform, pl.updated_at, i.attributes FROM platform_listings pl JOIN items i ON i.id = pl.item_id
     WHERE pl.status = 'live' AND i.status != 'sold' AND pl.updated_at < datetime('now', ?)`
  ).all(`-${STALE_DAYS} days`) as { item_id: string; platform: string; updated_at: string; attributes: string | null }[];
  for (const r of rows) {
    const a = r.attributes ? JSON.parse(r.attributes) : null;
    const name = a ? `${a.brand} ${a.item_type}` : "An item";
    notify("stale", `${name} has been live for ${STALE_DAYS}+ days on ${r.platform}`, "Refresh it to get back to the top of search: drop the price slightly, or delete and relist with the photos in a new order.", `/items/${r.item_id}`, `stale:${r.item_id}:${r.platform}:${r.updated_at}`);
  }
  return rows.length;
}

export async function runJobs() {
  const deals = await scanAll();
  const stale = checkStaleListings();
  return { deals, stale };
}
