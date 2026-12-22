import { nanoid } from "nanoid";
import { db } from "./db";
import { uid } from "./context";
import { PRO, gbp, type Plan } from "./plans";

/** What each plan includes, and how much of it has been used this week (from Monday, UTC) or month. */
export type UseKind = "item" | "check" | "search";

const sqlTime = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
function periodStart(plan: Plan, now = new Date()) {
  const monthly = plan.period === "month";
  return sqlTime(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), monthly ? 1 : now.getUTCDate() - ((now.getUTCDay() + 6) % 7))));
}

function count(kind: UseKind, plan: Plan, userId: string) {
  return (db.prepare("SELECT COUNT(*) n FROM usage_events WHERE user_id = ? AND kind = ? AND at >= ?").get(userId, kind, periodStart(plan)) as { n: number }).n;
}

export function used(kind: UseKind, plan: Plan, userId = uid()) {
  if (plan.checks !== "shared" || kind === "search") return count(kind, plan, userId);
  // Monthly plans share one allowance. Use from before usage_events existed is in the old usage table.
  const before = plan.period === "month"
    ? (db.prepare("SELECT items FROM usage WHERE user_id = ? AND month = ?").get(userId, new Date().toISOString().slice(0, 7)) as { items: number } | undefined)?.items ?? 0
    : 0;
  return before + count("item", plan, userId) + count("check", plan, userId);
}

export const limitOf = (kind: UseKind, plan: Plan): number | null =>
  kind === "search" ? plan.searches : kind === "check" && plan.checks !== "shared" ? plan.checks : plan.items;

export function recordUse(kind: UseKind, key: string = nanoid(10), userId = uid()) {
  return db.prepare("INSERT OR IGNORE INTO usage_events (user_id, kind, key) VALUES (?, ?, ?)").run(userId, kind, key).changes > 0;
}

/**
 * An item's place in the allowance is given back if the AI fails before it has done its job, and used again
 * once the AI works. "item_refunded" marks items waiting for that.
 */
export function refundItem(id: string) {
  db.prepare("UPDATE OR REPLACE usage_events SET kind = 'item_refunded' WHERE user_id = ? AND kind = 'item' AND key = ?").run(uid(), id);
}
const refunded = (id: string) => !!db.prepare("SELECT 1 FROM usage_events WHERE user_id = ? AND kind = 'item_refunded' AND key = ?").get(uid(), id);
/** A 402 reply if this item was given back and there's no room for it now, otherwise null. */
export const itemRefused = (id: string, plan: Plan) => (refunded(id) ? noneLeft("item", plan) : null);
/** Call when the AI has worked on an item. */
export function rechargeItem(id: string) {
  db.prepare("UPDATE OR REPLACE usage_events SET kind = 'item', at = datetime('now') WHERE user_id = ? AND kind = 'item_refunded' AND key = ?").run(uid(), id);
}

/**
 * Takes one Fakeometer check before the AI runs, so several sent at once can't slip past the limit, and gives it
 * back if the check fails.
 */
export async function withCheck<T>(plan: Plan, fn: () => Promise<T>): Promise<T | Response> {
  const refused = noneLeft("check", plan);
  if (refused) return refused;
  const key = nanoid(10), userId = uid();
  recordUse("check", key, userId);
  try {
    return await fn();
  } catch (e) {
    db.prepare("DELETE FROM usage_events WHERE user_id = ? AND kind = 'check' AND key = ?").run(userId, key);
    throw e;
  }
}

/** The allowances to show for a plan, such as "2 of 10 items this week". */
export interface UsageRow { label: string; used: number; limit: number; per: Plan["period"] }
export function usageRows(plan: Plan, userId = uid()): UsageRow[] {
  const row = (kind: UseKind, label: string): UsageRow => ({ label, used: used(kind, plan, userId), limit: limitOf(kind, plan) ?? 0, per: plan.period });
  if (plan.id === "free") return [row("search", "searches")];
  if (plan.checks === "shared") return [row("item", "items and checks")];
  return [row("item", "items"), row("check", "Fakeometer checks")];
}

const refuse = (error: string, plan: Plan) => Response.json({ error, upgrade: plan.id !== "pro" }, { status: 402 });
const resets = (plan: Plan) => (plan.period === "week" ? "You get more on Monday." : "Your allowance resets on the 1st.");
const proPrice = `${gbp(PRO.pricePence)} a month`;

/** A 402 reply if the plan has no items (or checks) left, otherwise null. */
export function noneLeft(kind: "item" | "check", plan: Plan): Response | null {
  const limit = limitOf(kind, plan) ?? 0;
  if (!limit) return needsPro(plan, kind === "item" ? "Listing items" : "The Fakeometer");
  if (used(kind, plan) < limit) return null;
  const what = plan.checks === "shared" ? "items and checks" : kind === "item" ? "items" : "Fakeometer checks";
  return refuse(`You've used all ${limit} ${what} for this ${plan.period}. ${resets(plan)}`, plan);
}

/** A 402 reply for something only paid plans include, otherwise null. */
export const needsPro = (plan: Plan, what: string): Response | null =>
  plan.id === "free" ? refuse(`${what} is part of Pro, which is ${proPrice}.`, plan) : null;

// ---------- searches ----------
/** The same search counts once a day, so refreshing or changing the max price doesn't use another. */
const searchKey = (q: string) => `${new Date().toISOString().slice(0, 10)}:${q.trim().toLowerCase().replace(/\s+/g, " ")}`;

export function canSearch(plan: Plan, q: string) {
  if (plan.searches == null || used("search", plan) < plan.searches) return true;
  return !!db.prepare("SELECT 1 FROM usage_events WHERE user_id = ? AND kind = 'search' AND key = ?").get(uid(), searchKey(q));
}

export const outOfSearches = (plan: Plan) =>
  `You've used your ${plan.searches} free searches this week. ${resets(plan)} Pro has unlimited searches for ${proPrice}.`;

/** Uses up one search. Returns a 402 reply if there are none left, otherwise null. */
export function spendSearch(plan: Plan, q: string): Response | null {
  if (plan.searches == null) return null;
  if (!canSearch(plan, q)) return refuse(outOfSearches(plan), plan);
  recordUse("search", searchKey(q));
  return null;
}

/** Gives the search back when no site could be searched. */
export function refundSearch(q: string) {
  db.prepare("DELETE FROM usage_events WHERE user_id = ? AND kind = 'search' AND key = ?").run(uid(), searchKey(q));
}
