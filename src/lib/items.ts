import fs from "fs";
import path from "path";
import { nanoid } from "nanoid";
import { db, UPLOAD_DIR } from "./db";
import { uid } from "./context";
import { countItemUse } from "./users";
import { AI_CALLS_PER_ITEM } from "./plans";
import { enhancePhoto } from "./enhance";
import { notify } from "./notify";
import { PLATFORM_RULES } from "./platforms";
import type { ItemAttributes, ListingDraft, Platform, PricingResult } from "./types";

export interface Photo { id: string; position: number; original_file: string; enhanced_file: string | null }
export interface PlatformListing {
  platform: Platform; status: "live" | "needs_delist" | "delisted" | "sold"; url: string | null; external_id: string | null; updated_at: string;
  listed_at: string | null; views: number | null; likes: number | null; stats_at: string | null;
}
export interface Item {
  id: string;
  created_at: string;
  status: "draft" | "ready" | "listed" | "sold";
  sold_platform: Platform | null;
  sold_at: string | null;
  sold_price: number | null;
  attributes: ItemAttributes | null;
  pricing: PricingResult | null;
  listings: ListingDraft[] | null;
  notes: string | null;
  photos: Photo[];
  platform_listings: PlatformListing[];
}

type Row = { id: string; created_at: string; status: Item["status"]; sold_platform: Platform | null; sold_at: string | null; sold_price: number | null; attributes: string | null; pricing: string | null; listings: string | null; notes: string | null };
const parse = <T,>(s: string | null): T | null => (s ? (JSON.parse(s) as T) : null);

function hydrate(r: Row): Item {
  return {
    ...r,
    attributes: parse(r.attributes),
    pricing: parse(r.pricing),
    listings: parse(r.listings),
    photos: db.prepare("SELECT id, position, original_file, enhanced_file FROM photos WHERE item_id = ? ORDER BY position").all(r.id) as Photo[],
    platform_listings: db.prepare("SELECT platform, status, url, external_id, updated_at, listed_at, views, likes, stats_at FROM platform_listings WHERE item_id = ? ORDER BY platform").all(r.id) as PlatformListing[],
  };
}

export function getItem(id: string): Item | null {
  const r = db.prepare("SELECT * FROM items WHERE id = ? AND user_id = ?").get(id, uid()) as Row | undefined;
  return r ? hydrate(r) : null;
}

export function listItems(): Item[] {
  return (db.prepare("SELECT * FROM items WHERE user_id = ? ORDER BY created_at DESC").all(uid()) as Row[]).map(hydrate);
}

const EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".avif"]);

export async function createItem(files: File[]): Promise<Item> {
  const id = nanoid(10);
  db.prepare("INSERT INTO items (id, user_id) VALUES (?, ?)").run(id, uid());
  countItemUse();
  let pos = 0;
  for (const f of files) {
    const ext = path.extname(f.name).toLowerCase();
    if (!EXT.has(ext) && !f.type.startsWith("image/")) continue;
    const pid = nanoid(10);
    const orig = `${id}_${pid}_orig${EXT.has(ext) ? ext : ".jpg"}`;
    const enh = `${id}_${pid}_enh.jpg`;
    fs.writeFileSync(path.join(UPLOAD_DIR, orig), Buffer.from(await f.arrayBuffer()));
    let enhanced: string | null = enh;
    try {
      await enhancePhoto(path.join(UPLOAD_DIR, orig), path.join(UPLOAD_DIR, enh));
    } catch {
      enhanced = null;
    }
    db.prepare("INSERT INTO photos (id, item_id, position, original_file, enhanced_file) VALUES (?, ?, ?, ?, ?)").run(pid, id, pos++, orig, enhanced);
  }
  if (pos === 0) {
    deleteItem(id);
    throw new Error("No usable images were uploaded.");
  }
  return getItem(id)!;
}

export function updateItem(id: string, patch: Partial<Pick<Item, "attributes" | "pricing" | "listings" | "notes" | "status">>) {
  const cur = getItem(id);
  if (!cur) throw new Error("Item not found");
  const next = { ...cur, ...patch };
  db.prepare("UPDATE items SET attributes = ?, pricing = ?, listings = ?, notes = ?, status = ? WHERE id = ?").run(
    next.attributes ? JSON.stringify(next.attributes) : null,
    next.pricing ? JSON.stringify(next.pricing) : null,
    next.listings ? JSON.stringify(next.listings) : null,
    next.notes,
    next.status,
    id
  );
  void uid; // ownership already checked by getItem above
  return getItem(id)!;
}

/** Counts one AI run (identify or rewrite) against the item. False once the per-item cap is hit. */
export function spendAiCall(id: string) {
  const r = db.prepare("UPDATE items SET ai_calls = ai_calls + 1 WHERE id = ? AND user_id = ? AND ai_calls < ?").run(id, uid(), AI_CALLS_PER_ITEM);
  return r.changes > 0;
}

/** Gives the AI run back when the call failed. */
export function refundAiCall(id: string) {
  db.prepare("UPDATE items SET ai_calls = MAX(0, ai_calls - 1) WHERE id = ? AND user_id = ?").run(id, uid());
}

export function deleteItem(id: string) {
  if (!getItem(id)) return;
  const photos = db.prepare("SELECT original_file, enhanced_file FROM photos WHERE item_id = ?").all(id) as Photo[];
  for (const p of photos) for (const f of [p.original_file, p.enhanced_file]) if (f) fs.rmSync(path.join(UPLOAD_DIR, f), { force: true });
  db.prepare("DELETE FROM items WHERE id = ? AND user_id = ?").run(id, uid());
}

export function photoPaths(item: Item, which: "original" | "enhanced") {
  return item.photos.map((p) => path.join(UPLOAD_DIR, which === "enhanced" && p.enhanced_file ? p.enhanced_file : p.original_file));
}

/**
 * Central inventory record per platform. Marking an item sold on one platform
 * flags every other live listing as needs_delist so it can't be sold twice.
 */
export const setPlatformStatus = db.transaction(
  (id: string, platform: Platform, action: "listed" | "sold" | "delisted", url?: string | null, externalId?: string | null, soldPrice?: number | null) => {
    const item = getItem(id);
    if (!item) throw new Error("Item not found");
    if (action === "listed" && item.status === "sold") throw new Error(`Already sold on ${item.sold_platform}. Don't list it again.`);
    const status = action === "listed" ? "live" : action;
    db.prepare(
      `INSERT INTO platform_listings (item_id, platform, status, url, external_id, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(item_id, platform) DO UPDATE SET status = excluded.status, url = COALESCE(excluded.url, platform_listings.url),
         external_id = COALESCE(excluded.external_id, platform_listings.external_id), updated_at = excluded.updated_at`
    ).run(id, platform, status, url ?? null, externalId ?? null);
    // A new listing (or a repost) starts its clock again, and old views no longer apply.
    if (action === "listed") {
      db.prepare("UPDATE platform_listings SET listed_at = datetime('now'), views = NULL, likes = NULL, stats_at = NULL WHERE item_id = ? AND platform = ?").run(id, platform);
      db.prepare("DELETE FROM post_reminders WHERE item_id = ? AND platform = ? AND sent_at IS NULL").run(id, platform);
    }

    if (action === "sold") {
      db.prepare("UPDATE items SET status = 'sold', sold_platform = ?, sold_at = datetime('now'), sold_price = ? WHERE id = ?")
        .run(platform, soldPrice ?? item.listings?.find((l) => l.platform === platform)?.price ?? item.pricing?.suggested_price ?? null, id);
      db.prepare("UPDATE platform_listings SET status = 'needs_delist', updated_at = datetime('now') WHERE item_id = ? AND platform != ? AND status = 'live'").run(id, platform);
      const others = (db.prepare("SELECT platform FROM platform_listings WHERE item_id = ? AND status = 'needs_delist'").all(id) as { platform: string }[]).map((r) => r.platform);
      const name = item.attributes ? `${item.attributes.brand} ${item.attributes.item_type}` : "An item";
      const nm = (p: string) => PLATFORM_RULES[p as Platform].name;
      const list = others.map(nm).join(" and ");
      if (others.length)
        notify("delist", `Sold on ${nm(platform)}: remove it from ${list} now`, `${name} sold on ${nm(platform)}. It's still live on ${list}, so delete those listings to avoid selling it twice.`, `/items/${id}`, `delist:${id}`);
    } else if (item.status !== "sold") {
      const live = db.prepare("SELECT COUNT(*) n FROM platform_listings WHERE item_id = ? AND status = 'live'").get(id) as { n: number };
      db.prepare("UPDATE items SET status = ? WHERE id = ?").run(live.n > 0 ? "listed" : item.listings ? "ready" : "draft", id);
    }
    return getItem(id)!;
  }
);
