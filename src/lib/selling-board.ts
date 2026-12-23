import { nanoid } from "nanoid";
import { db, getSetting, setSetting } from "./db";
import { uid } from "./context";
import { autoEndEbay } from "./ebay-sync";
import { sellConfigured, sellConnected } from "./ebay";
import { idFromUrl, itemName, type ExtPlatform } from "./extension";
import { getItem, listItems, setPlatformStatus, type Item } from "./items";
import { allTrends, recordStats, type Trend } from "./listing-stats";
import { notify } from "./notify";
import { paidByRef, setMoney } from "./profit";
import { PLATFORM_RULES } from "./platforms";
import { BEST_TIMES, friendlyTime, goodTimeNow, listingHealth, nextBestTime, type HealthResult } from "./selling";
import { PLATFORMS, type Platform } from "./types";

/**
 * The selling dashboard: everything the seller has live on eBay, Vinted and Depop, and what to do next.
 *
 * Listings come from two places: items made in Vintify, and (for Vinted and Depop) the seller's own
 * page, read by the extension in their browser. The server never contacts Vinted or Depop. A sale
 * read off a page is always a question to the seller, never marked sold (or ended on eBay) by itself.
 */
export interface PageEntry { id: string; title: string; price: number; url: string; image?: string | null; sold: boolean; views?: number | null; likes?: number | null }
interface PageRow {
  id: string; platform: ExtPlatform; external_id: string; item_id: string | null; title: string; price: number; url: string; image: string | null;
  status: "live" | "sold" | "gone" | "removed"; ask: number; pos: number; listed_at: string | null; sold_at: string | null; views: number | null; likes: number | null;
}

const site = (p: Platform) => PLATFORM_RULES[p].name;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const pageRows = (platform?: ExtPlatform) =>
  (db.prepare("SELECT * FROM page_listings WHERE user_id = ? ORDER BY platform, pos").all(uid()) as PageRow[]).filter((r) => !platform || r.platform === platform);

/** The Vintify item a listing on the page belongs to: by its id, or an identical title when that's unambiguous. */
function findItem(items: Item[], platform: ExtPlatform, e: PageEntry): { item: Item; byTitle: boolean } | null {
  for (const item of items) {
    const pl = item.platform_listings.find((p) => p.platform === platform);
    if (pl && (pl.external_id === e.id || (pl.url && idFromUrl(platform, pl.url) === e.id))) return { item, byTitle: false };
  }
  if (e.sold) return null;
  const same = items.filter((i) => {
    if (i.status === "sold") return false;
    const pl = i.platform_listings.find((p) => p.platform === platform);
    if (pl && (pl.status !== "live" || pl.external_id || pl.url)) return false;
    const draft = i.listings?.find((l) => l.platform === platform)?.title;
    return !!draft && norm(draft) === norm(e.title);
  });
  return same.length === 1 ? { item: same[0], byTitle: true } : null;
}

const profileKey = (url: string) => {
  const u = new URL(url);
  const member = u.pathname.match(/^\/member\/(\d+)/);
  return member ? `member/${member[1]}` : u.pathname.replace(/\/+$/, "").toLowerCase();
};

/** Saves what the extension read from the seller's own page, and alerts them about anything that looks sold. */
export function savePage(platform: ExtPlatform, profileUrl: string, entries: PageEntry[], complete: boolean) {
  const found: { title: string; kind: "sold" | "gone" }[] = [];
  const result = db.transaction(() => {
    const profile = profileKey(profileUrl);
    const before = getSetting(`page_${platform}`);
    const first = before !== profile;
    // A different page: forget listings that only came from the old one.
    // Sales stay, because they're part of the seller's profit.
    if (first && before) db.prepare("DELETE FROM page_listings WHERE user_id = ? AND platform = ? AND NOT (status = 'sold' AND ask = 0 AND sold_at IS NOT NULL)").run(uid(), platform);
    const old = new Map(pageRows(platform).map((r) => [r.external_id, r]));
    const items = listItems();
    const seen = new Set<string>();
    let added = 0, linked = 0, reached = -1;

    const ask = (row: { id: string; title: string; item_id: string | null }, kind: "sold" | "gone") => {
      const item = row.item_id ? getItem(row.item_id) : null;
      const elsewhere = item?.platform_listings.filter((p) => p.platform !== platform && p.status === "live").map((p) => site(p.platform)) ?? [];
      const name = row.title.slice(0, 60);
      const rest = elsewhere.length ? ` It's still up on ${elsewhere.join(" and ")}, so confirm it in Vintify and take it down there.` : "";
      if (kind === "sold") notify("sale", `Sold on ${site(platform)}: ${name}`, `${site(platform)} shows it as sold.${rest || " Open Vintify to confirm."}`, "/selling", `pagesold:${row.id}`);
      else notify("sale", `Did this sell on ${site(platform)}? ${name}`, `It's no longer on your ${site(platform)} page.${rest || " Tell Vintify if it sold or you took it down."}`, "/selling", `pagegone:${row.id}:${new Date().toISOString().slice(0, 10)}`);
      found.push({ title: row.title, kind });
    };

    entries.forEach((e, pos) => {
      if (seen.has(e.id)) return;
      seen.add(e.id);
      const prev = old.get(e.id);
      const match = findItem(items, platform, e);
      let item = match?.item ?? null;
      if (match?.byTitle) {
        const pl = match.item.platform_listings.find((p) => p.platform === platform);
        if (pl) db.prepare("UPDATE platform_listings SET external_id = ?, url = ? WHERE item_id = ? AND platform = ?").run(e.id, e.url, match.item.id, platform);
        else setPlatformStatus(match.item.id, platform, "listed", e.url, e.id); // posted, but never marked listed
        item = getItem(match.item.id);
        if (item) items[items.findIndex((i) => i.id === item!.id)] = item; // so a second listing with this title isn't linked too
      }
      if (item) linked++;
      const liveInVintify = item?.platform_listings.some((p) => p.platform === platform && p.status === "live") ?? false;
      if (!e.sold && (e.views != null || e.likes != null)) {
        recordStats(platform, e.id, e.views ?? null, e.likes ?? null);
        if (item && liveInVintify) db.prepare("UPDATE platform_listings SET views = COALESCE(?, views), likes = COALESCE(?, likes), stats_at = datetime('now') WHERE item_id = ? AND platform = ?").run(e.views ?? null, e.likes ?? null, item.id, platform);
      }
      if (!prev) {
        const id = nanoid(10);
        const asks = e.sold && liveInVintify;
        db.prepare(`INSERT INTO page_listings (id, user_id, platform, external_id, item_id, title, price, url, image, status, ask, pos, views, likes, listed_at, sold_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${first ? "NULL" : "datetime('now')"}, NULL)`)
          .run(id, uid(), platform, e.id, item?.id ?? null, e.title, e.price, e.url, e.image ?? null, e.sold ? "sold" : "live", asks ? 1 : 0, pos, e.views ?? null, e.likes ?? null);
        if (!e.sold) added++;
        if (asks) ask({ id, title: e.title, item_id: item!.id }, "sold");
        return;
      }
      if (prev.status === "live" && !e.sold) reached = Math.max(reached, prev.pos);
      // Once the seller has confirmed a sale or a removal, a "sold" label changes nothing.
      const newlySold = e.sold && (prev.status === "live" || (prev.status === "gone" && !!prev.ask));
      const status = e.sold ? (newlySold ? "sold" : prev.status) : "live";
      db.prepare("UPDATE page_listings SET title = ?, price = ?, url = ?, image = COALESCE(?, image), item_id = COALESCE(?, item_id), status = ?, ask = ?, pos = ?, views = COALESCE(?, views), likes = COALESCE(?, likes), last_seen = datetime('now'), sold_at = CASE WHEN ? = 'live' THEN NULL ELSE sold_at END WHERE id = ?")
        .run(e.title, prev.status === "sold" && !prev.ask && e.sold ? prev.price : e.price || prev.price, e.url, e.image ?? null, item?.id ?? null, status, newlySold ? 1 : e.sold ? prev.ask : 0, pos, e.views ?? null, e.likes ?? null, status, prev.id);
      if (newlySold) ask({ id: prev.id, title: e.title, item_id: item?.id ?? prev.item_id }, "sold");
    });

    // Missing listings. Pages load bit by bit, so one only counts as gone if the whole page was read or
    // something that used to come after it is still there. If most of them vanish at once, it's a bad read.
    const live = [...old.values()].filter((r) => r.status === "live");
    const missing = live.filter((r) => !seen.has(r.external_id) && (complete || r.pos < reached));
    const badRead = missing.length > 2 && missing.length > live.length / 2;
    if (!badRead) for (const r of missing) {
      const pl = r.item_id ? getItem(r.item_id)?.platform_listings.find((p) => p.platform === platform) : null;
      const current = !pl || pl.external_id === r.external_id || (!!pl.url && idFromUrl(platform, pl.url) === r.external_id);
      if (pl && current && pl.status === "needs_delist") setPlatformStatus(r.item_id!, platform, "delisted"); // taken down as asked
      const settled = !!pl && (!current || pl.status !== "live");
      db.prepare("UPDATE page_listings SET status = ?, ask = ? WHERE id = ?").run(settled ? "removed" : "gone", settled ? 0 : 1, r.id);
      if (!settled) ask(r, "gone");
    }
    setSetting(`page_${platform}`, profile);
    setSetting(`page_${platform}_at`, new Date().toISOString());
    return { live: entries.filter((e) => !e.sold).length, added, linked };
  })();
  return { ...result, found };
}

/** The seller's answer about a listing from their page: it sold, or they took it down. */
export async function answerPageListing(id: string, action: "sold" | "removed", price?: number | null, paid?: number | null) {
  const r = db.prepare("SELECT * FROM page_listings WHERE id = ? AND user_id = ?").get(id, uid()) as PageRow | undefined;
  if (!r) return false;
  const item = r.item_id ? getItem(r.item_id) : null;
  const live = item?.platform_listings.some((p) => p.platform === r.platform && p.status === "live");
  if (action === "sold") {
    if (paid != null) setMoney(item ? `item:${item.id}` : `page:${id}`, { paid });
    db.prepare("UPDATE page_listings SET status = 'sold', ask = 0, sold_at = datetime('now'), price = COALESCE(?, price) WHERE id = ?").run(price ?? null, id);
    if (item && live && item.status !== "sold") {
      setPlatformStatus(item.id, r.platform, "sold", null, null, price ?? (r.price || null));
      await autoEndEbay(item.id);
    }
  } else {
    db.prepare("UPDATE page_listings SET status = 'removed', ask = 0 WHERE id = ?").run(id);
    if (item && live) setPlatformStatus(item.id, r.platform, "delisted");
  }
  return true;
}

// ---------------- the dashboard ----------------
export interface BoardListing { platform: Platform; price: number | null; url: string | null; listedAt: string | null; views: number | null; likes: number | null; health: HealthResult | null; trend: Trend | null }
export interface BoardRow { key: string; itemId: string | null; pageId: string | null; name: string; image: string | null; paid: number | null; listings: BoardListing[] }
export type Todo =
  | { kind: "delist"; key: string; name: string; image: string | null; itemId: string; platform: Platform; soldOn: Platform | null; url: string | null }
  | { kind: "sold"; key: string; name: string; image: string | null; pageId: string; platform: Platform; price: number; paid: number | null; gone: boolean; url: string }
  | { kind: "repost"; key: string; name: string; image: string | null; itemId: string | null; pageId: string | null; platform: Platform; detail: string; url: string | null }
  | { kind: "post"; key: string; name: string; image: string | null; itemId: string };
export interface Board {
  rows: BoardRow[]; todo: Todo[];
  live: Record<Platform, number>; asking: number; soldMonth: { count: number; total: number };
  best: { platform: Platform; now: boolean; next: string }[];
  pages: Record<ExtPlatform, string | null>;       // when each page was last read
  ebay: "on" | "off" | "unavailable";
}

const photo = (i: Item) => (i.photos[0] ? `/api/files/${i.photos[0].enhanced_file ?? i.photos[0].original_file}` : null);
const ukMonth = (s: string | Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit" }).format(typeof s === "string" ? new Date(s.replace(" ", "T") + "Z") : s);

export function getBoard(now = new Date()): Board {
  const items = listItems();
  const pages = pageRows();
  const paid = paidByRef();
  const trends = allTrends(now.getTime());
  const trend = (p: Platform, id: string | null | undefined) => (id && trends.get(`${p}:${id}`)) || null;
  const rows: BoardRow[] = [], todo: Todo[] = [];
  const live: Record<Platform, number> = { vinted: 0, ebay: 0, depop: 0 };
  let asking = 0;

  for (const r of pages) if (r.ask) todo.push({ kind: "sold", key: `s${r.id}`, name: r.title, image: r.image, pageId: r.id, platform: r.platform, price: r.price, paid: paid.get(r.item_id ? `item:${r.item_id}` : `page:${r.id}`) ?? null, gone: r.status === "gone", url: r.url });

  const reposts: Todo[] = [], posts: Todo[] = [];
  for (const i of items) {
    const name = itemName(i), image = photo(i);
    for (const l of i.platform_listings) if (l.status === "needs_delist") todo.unshift({ kind: "delist", key: `d${i.id}${l.platform}`, name, image, itemId: i.id, platform: l.platform, soldOn: i.sold_platform, url: l.url });
    if (i.status === "ready" && i.listings?.length) posts.push({ kind: "post", key: `p${i.id}`, name, image, itemId: i.id });
    const up = i.platform_listings.filter((l) => l.status === "live");
    if (!up.length || i.status === "sold") continue;
    const listings = up.map((l): BoardListing => {
      live[l.platform]++;
      const onPage = pages.find((r) => r.item_id === i.id && r.platform === l.platform && r.status === "live");
      const listedAt = l.listed_at ?? l.updated_at;
      const health = listingHealth(listedAt, l.views, l.likes, now);
      if (health.level === "repost") reposts.push({ kind: "repost", key: `r${i.id}${l.platform}`, name, image, itemId: i.id, pageId: null, platform: l.platform, detail: health.detail, url: l.url });
      return { platform: l.platform, price: onPage?.price || i.listings?.find((d) => d.platform === l.platform)?.price || i.pricing?.suggested_price || null, url: l.url, listedAt, views: l.views, likes: l.likes, health, trend: trend(l.platform, l.external_id ?? (l.url && l.platform !== "ebay" ? idFromUrl(l.platform, l.url) : null)) };
    });
    asking += Math.max(...listings.map((l) => l.price ?? 0));
    rows.push({ key: i.id, itemId: i.id, pageId: null, name, image, paid: i.paid, listings });
  }

  const shown = new Set(rows.map((r) => r.itemId));
  const soldItems = new Set(items.filter((i) => i.status === "sold").map((i) => i.id));
  for (const r of pages) {
    // Linked listings are already in the item's row, or in "take it down" if the item sold elsewhere.
    if (r.status !== "live" || (r.item_id && (shown.has(r.item_id) || soldItems.has(r.item_id)))) continue;
    live[r.platform]++;
    asking += r.price;
    const health = r.listed_at ? listingHealth(r.listed_at, r.views, r.likes, now) : null;
    if (health?.level === "repost") reposts.push({ kind: "repost", key: `r${r.id}`, name: r.title, image: r.image, itemId: null, pageId: r.id, platform: r.platform, detail: health.detail, url: r.url });
    rows.push({ key: r.id, itemId: null, pageId: r.id, name: r.title, image: r.image, paid: paid.get(`page:${r.id}`) ?? null, listings: [{ platform: r.platform, price: r.price || null, url: r.url, listedAt: r.listed_at, views: r.views, likes: r.likes, health: health?.level === "check" ? null : health, trend: trend(r.platform, r.external_id) }] });
  }

  const month = ukMonth(now);
  const soldNow = [
    ...items.filter((i) => i.status === "sold" && i.sold_at && ukMonth(i.sold_at) === month).map((i) => i.sold_price ?? i.pricing?.suggested_price ?? 0),
    ...pages.filter((r) => r.status === "sold" && !r.ask && r.sold_at && !(r.item_id && soldItems.has(r.item_id)) && ukMonth(r.sold_at) === month).map((r) => r.price),
  ];
  return {
    rows, todo: [...todo, ...reposts, ...posts], live, asking,
    soldMonth: { count: soldNow.length, total: soldNow.reduce((a, b) => a + b, 0) },
    best: PLATFORMS.map((p) => ({ platform: p, now: goodTimeNow(p, now), next: friendlyTime(nextBestTime(p, now), now) })),
    pages: { vinted: getSetting("page_vinted_at"), depop: getSetting("page_depop_at") },
    ebay: sellConnected() ? "on" : sellConfigured() ? "off" : "unavailable",
  };
}

// ---------------- jobs ----------------
/** On the best evenings for Vinted, reminds the seller about items that are ready but not posted anywhere. */
export function nudgeToPost(now = new Date()) {
  const ready = listItems().filter((i) => i.status === "ready" && i.listings?.length);
  const best = BEST_TIMES.vinted.windows[0];
  if (!ready.length || !goodTimeNow("vinted", now)) return 0;
  const uk = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(now);
  const hour = Number(uk.find((p) => p.type === "hour")!.value);
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(uk.find((p) => p.type === "weekday")!.value);
  if (!best.days.includes(day) || hour < best.from) return 0;
  const names = ready.slice(0, 3).map(itemName).join(", ");
  notify("reminder", `Good time to post: ${ready.length} item${ready.length > 1 ? "s" : ""} ready`, `${names}${ready.length > 3 ? ` and ${ready.length - 3} more` : ""}. Lots of buyers are looking this evening.`, "/selling", `nudge:${now.toISOString().slice(0, 10)}`);
  return 1;
}

/** Listings that only exist on the seller's page and have been up for a while. */
export function stalePageListings(days: number) {
  const rows = db.prepare("SELECT * FROM page_listings WHERE user_id = ? AND status = 'live' AND item_id IS NULL AND listed_at IS NOT NULL AND listed_at < datetime('now', ?)").all(uid(), `-${days} days`) as PageRow[];
  for (const r of rows) notify("stale", `Time for a refresh on ${site(r.platform)}: ${r.title.slice(0, 60)}`, `It's been up for ${days}+ days. Try a different first photo, or drop the price a little.`, "/selling", `stalepage:${r.id}`);
  return rows.length;
}
