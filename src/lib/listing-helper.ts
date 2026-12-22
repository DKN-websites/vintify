import { nanoid } from "nanoid";
import { db } from "./db";
import { uid } from "./context";
import { getItem } from "./items";
import { idFromUrl, type ExtPlatform } from "./extension";
import { recordStats } from "./listing-stats";
import { notify } from "./notify";
import { PLATFORM_RULES } from "./platforms";
import { listingHealth, nextBestTime, friendlyTime } from "./selling";
import type { Platform } from "./types";

/**
 * Listing helper (server side): the views and likes a seller reads off their own listing,
 * "post it now" reminders, and reminders to refresh listings that aren't getting seen.
 * Vinted and Depop have no API, so nothing here contacts them.
 */

export interface Reminder { id: string; item_id: string; platform: Platform; kind: "post" | "repost"; due_at: string; sent_at: string | null }

const itemName = (id: string) => {
  const a = getItem(id)?.attributes;
  return a ? `${a.brand} ${a.item_type}`.replace(/\s+/g, " ").trim() : "Your item";
};

/** Saves views and likes for a live listing. Either can be left empty. */
export function saveStats(itemId: string, platform: Platform, views: number | null, likes: number | null) {
  if (!getItem(itemId)) throw new Error("Item not found");
  const r = db.prepare("UPDATE platform_listings SET views = ?, likes = ?, stats_at = datetime('now') WHERE item_id = ? AND platform = ? AND status = 'live'")
    .run(views, likes, itemId, platform);
  if (!r.changes) throw new Error(`Mark it listed on ${PLATFORM_RULES[platform].name} first.`);
  const item = getItem(itemId)!;
  const pl = item.platform_listings.find((p) => p.platform === platform);
  const listing = pl?.external_id ?? (pl?.url && platform !== "ebay" ? idFromUrl(platform, pl.url) : null);
  if (listing) recordStats(platform, listing, views, likes);
  return item;
}

/**
 * Stats sent by the browser extension from the seller's own listing page. Matched by the listing's id
 * in the URL (so vinted.co.uk and vinted.com links both match), or the saved link. Returns null when the page isn't one of this user's Vintify items.
 */
export function saveStatsFromPage(platform: ExtPlatform, url: string, views: number | null, likes: number | null) {
  const clean = (u: string) => u.split(/[?#]/)[0].replace(/\/$/, "");
  const id = idFromUrl(platform, url);
  const rows = db.prepare(
    `SELECT pl.item_id, pl.url, pl.external_id FROM platform_listings pl JOIN items i ON i.id = pl.item_id
     WHERE i.user_id = ? AND pl.platform = ? AND pl.status = 'live'`
  ).all(uid(), platform) as { item_id: string; url: string | null; external_id: string | null }[];
  const row = rows.find((r) => (id && (r.external_id === id || (r.url && idFromUrl(platform, r.url) === id))) || (r.url && clean(r.url) === clean(url)));
  if (!row) {
    // Not made in Vintify, but it may be on the page the seller added to Selling.
    const own = id ? db.prepare("SELECT id, title, listed_at FROM page_listings WHERE user_id = ? AND platform = ? AND external_id = ? AND status = 'live'").get(uid(), platform, id) as { id: string; title: string; listed_at: string | null } | undefined : undefined;
    if (!own) return null;
    db.prepare("UPDATE page_listings SET views = COALESCE(?, views), likes = COALESCE(?, likes) WHERE id = ?").run(views, likes, own.id);
    recordStats(platform, id!, views, likes);
    return { item_id: null, name: own.title, health: listingHealth(own.listed_at, views, likes) };
  }
  const item = saveStats(row.item_id, platform, views, likes);
  const pl = item.platform_listings.find((p) => p.platform === platform)!;
  return { item_id: item.id, name: itemName(item.id), health: listingHealth(pl.listed_at, pl.views, pl.likes) };
}

export function listReminders(itemId: string): Reminder[] {
  return db.prepare("SELECT id, item_id, platform, kind, due_at, sent_at FROM post_reminders WHERE user_id = ? AND item_id = ? AND sent_at IS NULL ORDER BY due_at").all(uid(), itemId) as Reminder[];
}

/** Reminds the seller to post (or, for "repost", to freshen a listing up) at the next good time for that site, or at the time given. */
export function setReminder(itemId: string, platform: Platform, kind: "post" | "repost", at?: string | null) {
  if (!getItem(itemId)) throw new Error("Item not found");
  const due = at ? new Date(at) : nextBestTime(platform);
  if (isNaN(due.getTime()) || due.getTime() < Date.now() - 60_000) throw new Error("Pick a time in the future.");
  db.prepare(
    `INSERT INTO post_reminders (id, user_id, item_id, platform, kind, due_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(item_id, platform, kind) DO UPDATE SET due_at = excluded.due_at, sent_at = NULL`
  ).run(nanoid(10), uid(), itemId, platform, kind, due.toISOString());
  return listReminders(itemId);
}

export function cancelReminder(itemId: string, platform: Platform, kind: "post" | "repost") {
  db.prepare("DELETE FROM post_reminders WHERE user_id = ? AND item_id = ? AND platform = ? AND kind = ?").run(uid(), itemId, platform, kind);
  return listReminders(itemId);
}

/** Job: sends reminders that are due. */
export function sendDueReminders() {
  const due = db.prepare("SELECT id, item_id, platform, kind, due_at FROM post_reminders WHERE user_id = ? AND sent_at IS NULL AND due_at <= ?")
    .all(uid(), new Date().toISOString()) as Reminder[];
  for (const r of due) {
    const site = PLATFORM_RULES[r.platform].name;
    const name = itemName(r.item_id);
    if (r.kind === "post") notify("reminder", `Good time to post: ${name} on ${site}`, `Lots of buyers are on ${site} right now. Open the item, copy the listing and post it.`, `/items/${r.item_id}`, `remind:${r.id}:${r.due_at}`);
    else notify("reminder", `Freshen up your ${name} on ${site}`, `It's a busy time on ${site}. Change the first photo, lower the price a little or send an offer to people who liked it.`, `/items/${r.item_id}`, `remind:${r.id}:${r.due_at}`);
    db.prepare("UPDATE post_reminders SET sent_at = datetime('now') WHERE id = ?").run(r.id);
  }
  return due.length;
}

/** Job: tells the seller when a live listing isn't getting enough views (once per listing per stage). */
export function checkListingHealth() {
  const rows = db.prepare(
    `SELECT pl.item_id, pl.platform, pl.listed_at, pl.views, pl.likes, pl.stats_at FROM platform_listings pl JOIN items i ON i.id = pl.item_id
     WHERE i.user_id = ? AND pl.status = 'live' AND i.status != 'sold' AND pl.platform != 'ebay' AND pl.listed_at IS NOT NULL`
  ).all(uid()) as { item_id: string; platform: Platform; listed_at: string; views: number | null; likes: number | null; stats_at: string | null }[];
  let n = 0;
  for (const r of rows) {
    const h = listingHealth(r.listed_at, r.views, r.likes);
    const site = PLATFORM_RULES[r.platform].name;
    const name = itemName(r.item_id);
    const key = `health:${r.item_id}:${r.platform}:${r.listed_at}`;
    if (h.level === "check") {
      notify("reminder", `How's your ${name} doing on ${site}?`, `It's been up a few days. Open it on ${site}, then type its views and likes into Vintify to see if it needs a refresh.`, `/items/${r.item_id}`, `${key}:check`);
      n++;
    } else if (h.level === "repost" && r.stats_at) {
      // 14+ day listings are covered by the stale check; this one is for low views the seller reported.
      notify("stale", `Freshen up your ${name} on ${site}`, `${h.detail} Next busy time: ${friendlyTime(nextBestTime(r.platform))}.`, `/items/${r.item_id}`, `${key}:repost`);
      n++;
    }
  }
  return n;
}
