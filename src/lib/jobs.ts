import { db, getSetting, setSetting } from "./db";
import { uid } from "./context";
import { forEachUser } from "./users";
import { sendRenewalReminder } from "./billing-emails";
import { scanAll } from "./deals";
import { notify } from "./notify";
import { syncEbaySales } from "./ebay-sync";
import { checkListingHealth, sendDueReminders } from "./listing-helper";
import { nudgeToPost, stalePageListings } from "./selling-board";
import { PLATFORM_RULES } from "./platforms";
import type { Platform } from "./types";

export const STALE_DAYS = Number(process.env.VINTIFY_STALE_DAYS || 14);

/** Flags listings that have been live for a while so the seller can refresh them. */
export function checkStaleListings() {
  const rows = db.prepare(
    `SELECT pl.item_id, pl.platform, pl.updated_at, i.attributes FROM platform_listings pl JOIN items i ON i.id = pl.item_id
     WHERE i.user_id = ? AND pl.status = 'live' AND i.status != 'sold' AND COALESCE(pl.listed_at, pl.updated_at) < datetime('now', ?)`
  ).all(uid(), `-${STALE_DAYS} days`) as { item_id: string; platform: string; updated_at: string; attributes: string | null }[];
  for (const r of rows) {
    const a = r.attributes ? JSON.parse(r.attributes) : null;
    const name = a ? `${a.brand} ${a.item_type}` : "An item";
    notify("stale", `${name} has been live for ${STALE_DAYS}+ days on ${PLATFORM_RULES[r.platform as Platform]?.name ?? r.platform}`, "Try a different first photo, drop the price slightly, or send an offer to people who liked it. The item page has more tips.", `/items/${r.item_id}`, `stale:${r.item_id}:${r.platform}:${r.updated_at}`);
  }
  return rows.length;
}

/** Jobs for the user in context. Deal scans run as often as their plan allows (never on Free). */
export async function runJobs(scanMinutes: number | null) {
  const sales = await syncEbaySales().catch((e) => {
    notify("system", "Couldn't check eBay for sales", (e as Error).message, "/settings", `salesfail:${new Date().toISOString().slice(0, 13)}`);
    return 0;
  });
  let deals = 0;
  const last = Number(getSetting("last_deal_scan") ?? 0);
  if (scanMinutes != null && Date.now() - last >= scanMinutes * 60_000 - 60_000) {
    deals = await scanAll(true);
    setSetting("last_deal_scan", String(Date.now()));
  }
  const stale = checkStaleListings() + stalePageListings(STALE_DAYS);
  const reminders = sendDueReminders() + checkListingHealth() + nudgeToPost();
  return { sales, deals, stale, reminders };
}

/** Background run for every user. */
export async function runAllJobs() {
  let users = 0;
  await forEachUser(async (u, plan) => {
    users++;
    await sendRenewalReminder(u);
    await runJobs(plan.scanMinutes);
  });
  return { users };
}
