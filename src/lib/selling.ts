import type { Platform } from "./types";

/**
 * Listing helper rules shared by the server and the browser: when to post on each site and
 * when a listing needs freshening up. Never suggest deleting a listing and posting it again: Vinted allows one
 * listing per item and seller guides warn against it. Pure functions only (no database), so the item page can use them too.
 *
 * Best times are UK time (Europe/London) and come from common seller guidance, for example
 * topdowntrading.co.uk's "best times to list" guide: evenings, and Sunday/Monday most of all.
 * They are rules of thumb, not data from the platforms.
 */
export const TZ = "Europe/London";

interface Window { days: number[]; from: number; to: number } // days: 0 = Sunday; hours 0..24, UK time
export interface BestTime { windows: Window[]; summary: string }

export const BEST_TIMES: Record<Platform, BestTime> = {
  vinted: {
    windows: [{ days: [0, 1, 3], from: 19, to: 22 }, { days: [0, 1, 3], from: 7, to: 9 }, { days: [2, 4], from: 19, to: 21 }],
    summary: "Sunday, Monday and Wednesday, 7–10pm (or 7–9am). Other weekday evenings are fine too.",
  },
  depop: {
    windows: [{ days: [0, 1, 2], from: 18, to: 21 }, { days: [0, 1, 2], from: 8, to: 10 }, { days: [3, 4], from: 18, to: 21 }],
    summary: "Sunday, Monday and Tuesday, 6–9pm (or 8–10am). Post just before, so it's fresh when people scroll.",
  },
  ebay: {
    windows: [{ days: [0, 1, 4], from: 19, to: 21 }, { days: [2, 3], from: 19, to: 21 }],
    summary: "Sunday, Monday and Thursday, 7–9pm. Buy It Now listings stay up for weeks, so this matters less than on Vinted and Depop.",
  },
};

const fmtParts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", hour: "numeric", hourCycle: "h23" });
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Day of week (0 = Sunday) and hour in UK time. */
function ukDayHour(d: Date) {
  const parts = fmtParts.formatToParts(d);
  const day = DAYS.indexOf(parts.find((p) => p.type === "weekday")!.value);
  const hour = Number(parts.find((p) => p.type === "hour")!.value) % 24;
  return { day, hour };
}

const inWindow = (p: Platform, d: Date) => {
  const { day, hour } = ukDayHour(d);
  return BEST_TIMES[p].windows.some((w) => w.days.includes(day) && hour >= w.from && hour < w.to);
};

/** True when right now is a good time to post. */
export const goodTimeNow = (p: Platform, now = new Date()) => inWindow(p, now);

/** The start of the next good posting window (on the hour), within the next 8 days. */
export function nextBestTime(p: Platform, now = new Date()): Date {
  const t = new Date(now);
  t.setUTCMinutes(0, 0, 0);
  for (let i = 1; i <= 24 * 8; i++) {
    const c = new Date(t.getTime() + i * 3600_000);
    if (inWindow(p, c)) return c;
  }
  return new Date(t.getTime() + 24 * 3600_000);
}

/** "Today 7pm", "Tomorrow 8am" or "Sunday 6pm", in UK time. */
export function friendlyTime(d: Date, now = new Date()) {
  const dayKey = (x: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(x);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(":00", "").replace(" ", "");
  if (dayKey(d) === dayKey(now)) return `Today ${time}`;
  if (dayKey(d) === dayKey(new Date(now.getTime() + 86400_000))) return `Tomorrow ${time}`;
  return `${new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long" }).format(d)} ${time}`;
}

// ---------------- Is it getting enough views? ----------------
export const REFRESH_TIPS: Record<Platform, string[]> = {
  vinted: [
    "Change the first photo (a clear, bright, full-length shot works best).",
    "Send an offer to anyone who favourited it.",
    "Add the brand, size, colour and measurements if any are missing, so it shows in more searches.",
    "Drop the price by about 10% if it's had views but no likes.",
  ],
  depop: [
    "Edit the listing: change the first photo and the first line of the description (that's what people see first).",
    "Send an offer to anyone who liked it.",
    "Drop the price by about 10% if it's had views but no likes.",
  ],
  ebay: [
    "Send an offer to watchers from the listing page.",
    "Lower the price a little, then press Update on eBay in Vintify.",
    "Add more item specifics and measurements so it shows in more searches.",
  ],
};

/** "repost" is the old name for "needs a refresh". It stays because installed copies of the extension look for it. */
export type Health = "new" | "check" | "ok" | "slow" | "repost";
export interface HealthResult { level: Health; title: string; detail: string }

/**
 * How a live listing is doing, from the views and likes the seller typed in (or the extension read
 * from their own listing page). Rough rules: a normal listing gets at least ~5 views a day in its first week.
 */
export function listingHealth(listedAt: string | null, views: number | null, likes: number | null, now = new Date()): HealthResult {
  const since = listedAt ? new Date(listedAt.replace(" ", "T") + (listedAt.endsWith("Z") ? "" : "Z")) : now;
  const days = Math.max(0, (now.getTime() - since.getTime()) / 86400_000);
  const d = Math.floor(days);
  const age = d === 0 ? "today" : d === 1 ? "1 day ago" : `${d} days ago`;
  if (days >= 14) return { level: "repost", title: "Time for a refresh", detail: `Listed ${age}. Older listings get seen less, so change the first photo, lower the price a little or send an offer.` };
  if (views == null && likes == null) {
    if (days < 3) return { level: "new", title: "Just listed", detail: `Listed ${age}. Check back in a couple of days.` };
    return { level: "check", title: "How's it doing?", detail: `Listed ${age}. Type in its views and likes so Vintify can tell you if it needs a refresh.` };
  }
  const v = views ?? 0, l = likes ?? 0;
  if (days < 2) return { level: "new", title: "Just listed", detail: `${v} views and ${l} likes so far. Give it a couple of days.` };
  const expected = 5 * Math.min(days, 7);
  if (views != null && v < expected * 0.5) return { level: "repost", title: "Not getting seen", detail: `Only ${v} views in ${d} days. Try a new first photo, or lower the price a little.` };
  if (views != null && v >= 40 && l === 0) return { level: "slow", title: "Seen but not liked", detail: `${v} views but no likes, so people see it and scroll past. Try a better first photo or a lower price.` };
  if (days >= 7 && l > 0) return { level: "slow", title: "Liked but not sold", detail: `${l} ${l === 1 ? "person likes" : "people like"} it. Send them an offer (about 10% off) to tip them over.` };
  if (days >= 7 && l === 0) return { level: "repost", title: "No likes after a week", detail: "Try a different first photo, or lower the price a little." };
  return { level: "ok", title: "Doing fine", detail: `${views != null ? `${v} views` : ""}${views != null && likes != null ? " and " : ""}${likes != null ? `${l} likes` : ""} in ${d} days. Leave it for now.` };
}
