import crypto from "crypto";
import { nanoid } from "nanoid";
import { db } from "./db";
import { PLANS, type Plan, type PlanId } from "./plans";
import { runAs, uid } from "./context";

export interface User {
  id: string; email: string; created_at: string; is_admin: number;
  plan: PlanId | null; plan_status: string | null; period_end: string | null;
  stripe_customer_id: string | null; stripe_subscription_id: string | null;
}
const COLS = "id, email, created_at, is_admin, plan, plan_status, period_end, stripe_customer_id, stripe_subscription_id";

// ---------- passwords (scrypt, salted) ----------
export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 32);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}
export function verifyPassword(pw: string, stored: string) {
  const [alg, s, h] = stored.split("$");
  if (alg !== "scrypt" || !s || !h) return false;
  const want = Buffer.from(h, "base64");
  const got = crypto.scryptSync(pw, Buffer.from(s, "base64"), want.length);
  return crypto.timingSafeEqual(got, want);
}

// ---------- lookups ----------
export const getUser = (id: string) => (db.prepare(`SELECT ${COLS} FROM users WHERE id = ?`).get(id) as User | undefined) ?? null;
export const findUserByEmail = (email: string) =>
  (db.prepare(`SELECT ${COLS}, password_hash FROM users WHERE email = ?`).get(email.trim()) as (User & { password_hash: string }) | undefined) ?? null;
export const findUserByCustomer = (customerId: string) =>
  (db.prepare(`SELECT ${COLS} FROM users WHERE stripe_customer_id = ?`).get(customerId) as User | undefined) ?? null;
export const listUsers = () => db.prepare(`SELECT ${COLS} FROM users ORDER BY created_at DESC`).all() as User[];

const ADMIN_EMAIL = () => (process.env.VINTIFY_ADMIN_EMAIL ?? "").trim().toLowerCase();
export const signupsOpen = () => process.env.VINTIFY_SIGNUPS !== "off";
/** Until the owner has signed up, only the owner's email can (so nobody else can claim the owner account first). */
export const ownerExists = () => !!db.prepare("SELECT 1 FROM users WHERE is_admin = 1").get();
export const isOwnerEmail = (email: string) => !!ADMIN_EMAIL() && email.trim().toLowerCase() === ADMIN_EMAIL();

export function createUser(email: string, password: string): User {
  const id = nanoid(12);
  const isAdmin = !!ADMIN_EMAIL() && email.trim().toLowerCase() === ADMIN_EMAIL();
  db.prepare("INSERT INTO users (id, email, password_hash, is_admin) VALUES (?, ?, ?, ?)").run(id, email.trim(), hashPassword(password), isAdmin ? 1 : 0);
  if (isAdmin) adoptOrphans(id);
  return getUser(id)!;
}

/** Data made before accounts existed (single-owner version) belongs to the owner. */
function adoptOrphans(userId: string) {
  db.transaction(() => {
    for (const t of ["items", "watches", "deals", "notifications"]) db.prepare(`UPDATE ${t} SET user_id = ? WHERE user_id IS NULL`).run(userId);
    db.prepare("INSERT OR IGNORE INTO user_settings (user_id, key, value) SELECT ?, key, value FROM settings").run(userId);
    db.prepare("DELETE FROM settings").run();
  })();
}

export function setPassword(userId: string, password: string) {
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), userId);
}

// ---------- plans ----------
/** Statuses that unlock the app. "comp" is free access the owner granted from the Admin page (not billed). */
const PAYING = new Set(["active", "trialing", "past_due", "comp"]);
const BILLED = new Set(["active", "trialing", "past_due"]);
export const isComp = (u: Pick<User, "plan_status">) => u.plan_status === "comp";
/** The plan a user can use right now. The owner (admin) always gets Pro for free. */
export function activePlan(u: Pick<User, "is_admin" | "plan" | "plan_status">): Plan | null {
  if (u.is_admin) return PLANS.pro;
  return u.plan && u.plan_status && PAYING.has(u.plan_status) ? PLANS[u.plan] : null;
}

export function setSubscription(userId: string, s: { plan: PlanId | null; status: string | null; periodEnd: string | null; customerId?: string | null; subscriptionId?: string | null }) {
  db.prepare(
    `UPDATE users SET plan = ?, plan_status = ?, period_end = ?, stripe_customer_id = COALESCE(?, stripe_customer_id),
       stripe_subscription_id = CASE WHEN ? THEN NULL ELSE COALESCE(?, stripe_subscription_id) END WHERE id = ?`
  ).run(s.plan, s.status, s.periodEnd, s.customerId ?? null, s.subscriptionId === null ? 1 : 0, s.subscriptionId ?? null, userId);
}

/** Owner only: give or take away free Pro access. Never touches someone who is paying through Stripe. */
export function setFreeAccess(userId: string, on: boolean): "ok" | "paying" {
  const u = getUser(userId);
  if (!u) return "ok";
  if (u.plan_status && BILLED.has(u.plan_status)) return "paying";
  if (on) db.prepare("UPDATE users SET plan = 'pro', plan_status = 'comp', period_end = NULL WHERE id = ?").run(userId);
  else db.prepare("UPDATE users SET plan = NULL, plan_status = NULL, period_end = NULL WHERE id = ? AND plan_status = 'comp'").run(userId);
  return "ok";
}

// ---------- usage ----------
const month = () => new Date().toISOString().slice(0, 7);
export function itemsUsedThisMonth(userId = uid()) {
  return (db.prepare("SELECT items FROM usage WHERE user_id = ? AND month = ?").get(userId, month()) as { items: number } | undefined)?.items ?? 0;
}
export function countItemUse(userId = uid()) {
  db.prepare("INSERT INTO usage (user_id, month, items) VALUES (?, ?, 1) ON CONFLICT(user_id, month) DO UPDATE SET items = items + 1").run(userId, month());
}

/** Runs fn once for every user who has an active plan (background jobs). */
export async function forEachActiveUser(fn: (u: User, plan: Plan) => Promise<unknown>) {
  for (const u of listUsers()) {
    const plan = activePlan(u);
    if (!plan) continue;
    await runAs(u, () => fn(u, plan)).catch((e) => console.error(`[vintify] job failed for ${u.id}:`, e));
  }
}
