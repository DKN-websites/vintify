import { db } from "./db";
import { uid } from "./context";
import type { Platform } from "./types";

/**
 * Views and likes over time for the seller's own listings, so the Selling page can say whether
 * something is getting more or less attention. Numbers come from the seller or their extension.
 */
export interface Trend {
  views: number | null;                 // gained in the last day (or since `hours` ago if tracked for less)
  likes: number | null;
  previous: number | null;              // gained the day before that, when known
  hours: number;                        // how long the gain covers, at most 24
  direction: "up" | "down" | "same" | null; // compared with the day before; null until there are two days to compare
}
interface Sample { at: string; views: number | null; likes: number | null }

const HOUR = 3600_000;
const KEEP_DAYS = 30;

/** Adds a reading. Repeats of the same numbers are kept only every 6 hours. */
export function recordStats(platform: Platform, listingId: string, views: number | null, likes: number | null, at = new Date()) {
  if (views == null && likes == null) return;
  const last = db.prepare("SELECT at, views, likes FROM listing_stats WHERE user_id = ? AND platform = ? AND listing_id = ? ORDER BY at DESC LIMIT 1").get(uid(), platform, listingId) as Sample | undefined;
  if (last && last.views === views && last.likes === likes && at.getTime() - Date.parse(last.at) < 6 * HOUR) return;
  db.prepare("INSERT OR REPLACE INTO listing_stats (user_id, platform, listing_id, at, views, likes) VALUES (?, ?, ?, ?, ?, ?)").run(uid(), platform, listingId, at.toISOString(), views, likes);
  db.prepare("DELETE FROM listing_stats WHERE user_id = ? AND platform = ? AND listing_id = ? AND at < ?").run(uid(), platform, listingId, new Date(at.getTime() - KEEP_DAYS * 24 * HOUR).toISOString());
}

/** How much one number grew over the last day, and over the day before that. */
function growth(samples: Sample[], key: "views" | "likes", now: number) {
  const s = samples.filter((x) => x[key] != null).map((x) => ({ t: Date.parse(x.at), v: x[key]! }));
  if (s.length < 2) return null;
  const latest = s[s.length - 1];
  if (now - latest.t > 24 * HOUR) return null; // nothing recent to go on
  const before = (hours: number) => s.findLast((x) => x.t <= now - hours * HOUR);
  const day = before(24);
  const from = day ?? s[0];
  // "The day before" needs a reading from about two days ago, not one from last week.
  const prev = before(48);
  return {
    gained: Math.max(0, latest.v - from.v),
    hours: Math.max(1, Math.min(24, Math.round((now - from.t) / HOUR))),
    stale: !!day && now - day.t > 36 * HOUR,
    previous: day && prev && now - prev.t <= 72 * HOUR ? Math.max(0, day.v - prev.v) : null,
  };
}

export function trendOf(samples: Sample[], now = Date.now()): Trend | null {
  const v = growth(samples, "views", now), l = growth(samples, "likes", now);
  const main = v ?? l;
  if (!main || main.stale) return null; // the gap is too long to call it "today"
  // A difference of one or two is noise.
  const direction = main.previous == null ? null
    : main.gained >= main.previous * 1.25 && main.gained - main.previous >= 2 ? "up"
    : main.gained <= main.previous * 0.75 && main.previous - main.gained >= 2 ? "down" : "same";
  return { views: v ? v.gained : null, likes: l && !l.stale ? l.gained : null, previous: main.previous, hours: main.hours, direction };
}

/** Trends for every listing with readings, keyed by `platform:listingId`. */
export function allTrends(now = Date.now()) {
  const rows = db.prepare("SELECT platform, listing_id, at, views, likes FROM listing_stats WHERE user_id = ? AND at > ? ORDER BY at")
    .all(uid(), new Date(now - 4 * 24 * HOUR).toISOString()) as (Sample & { platform: string; listing_id: string })[];
  const by = new Map<string, Sample[]>();
  for (const r of rows) { const k = `${r.platform}:${r.listing_id}`; const list = by.get(k); if (list) list.push(r); else by.set(k, [r]); }
  return new Map([...by].map(([k, s]) => [k, trendOf(s, now)]));
}
