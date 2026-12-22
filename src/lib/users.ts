import crypto from "crypto";
import { nanoid } from "nanoid";
import { db } from "./db";
import { EARLY_PRO, FREE, PLANS, type PaidPlanId, type Plan } from "./plans";
import { runAs } from "./context";

export interface User {
  id: string; email: string; created_at: string; is_admin: number;
  plan: PaidPlanId | null; plan_status: string | null; period_end: string | null;
  stripe_customer_id: string | null; stripe_subscription_id: string | null;
  early_pro: number;                     // subscribed to Pro before weekly limits, so keeps the monthly ones
  password_changed_at: number; cancel_at: string | null; subscribed_at: string | null;
}
const COLS = "id, email, created_at, is_admin, plan, plan_status, period_end, stripe_customer_id, stripe_subscription_id, early_pro, password_changed_at, cancel_at, subscribed_at";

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
  db.prepare("UPDATE users SET password_hash = ?, password_changed_at = ? WHERE id = ?").run(hashPassword(password), Math.floor(Date.now() / 1000), userId);
  db.prepare("DELETE FROM password_resets WHERE user_id = ?").run(userId);
}
export const passwordMatches = (userId: string, password: string) =>
  verifyPassword(password, (db.prepare("SELECT password_hash h FROM users WHERE id = ?").get(userId) as { h: string }).h);

// ---------- forgotten passwords ----------
export const RESET_MINUTES = 60;
const tokenHash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

/** A one-time token for the link we email. Only its hash is stored, and a new one replaces the last. */
export function newResetToken(userId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  db.transaction(() => {
    db.prepare("DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?").run(userId, Math.floor(Date.now() / 1000));
    db.prepare("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(tokenHash(token), userId, Math.floor(Date.now() / 1000) + RESET_MINUTES * 60);
  })();
  return token;
}
/** Uses up a token. Returns whose it was, or null if it's wrong, used or too old. */
export function useResetToken(token: string): string | null {
  const r = db.prepare("DELETE FROM password_resets WHERE token_hash = ? RETURNING user_id, expires_at").get(tokenHash(token)) as { user_id: string; expires_at: number } | undefined;
  return r && r.expires_at > Date.now() / 1000 ? r.user_id : null;
}

// ---------- plans ----------
const BILLED = new Set(["active", "trialing", "past_due"]);
/** "comp" is free Pro the owner granted from the Admin page (not billed). */
export const isComp = (u: Pick<User, "plan_status">) => u.plan_status === "comp";
/** Paying through Stripe right now. */
export const isPaying = (u: User): u is User & { plan: PaidPlanId } => !u.is_admin && !!u.plan && !!u.plan_status && BILLED.has(u.plan_status);
/** The plan a user can use right now: Free unless they pay or were given Pro. The owner (admin) gets the biggest one. */
export function activePlan(u: User): Plan {
  if (u.is_admin) return EARLY_PRO;
  if (isComp(u)) return PLANS.pro;
  if (!isPaying(u)) return FREE;
  return u.plan === "pro" && u.early_pro ? EARLY_PRO : PLANS[u.plan];
}

export function setSubscription(userId: string, s: { plan: PaidPlanId | null; status: string | null; periodEnd: string | null; cancelAt?: string | null; subscribedAt?: string | null; customerId?: string | null; subscriptionId?: string | null }) {
  db.prepare(
    `UPDATE users SET early_pro = CASE WHEN ? = 'pro' THEN early_pro ELSE 0 END, plan = ?, plan_status = ?, period_end = ?, cancel_at = ?, subscribed_at = ?, stripe_customer_id = COALESCE(?, stripe_customer_id),
       stripe_subscription_id = CASE WHEN ? THEN NULL ELSE COALESCE(?, stripe_subscription_id) END WHERE id = ?`
  ).run(s.plan, s.plan, s.status, s.periodEnd, s.cancelAt ?? null, s.subscribedAt ?? null, s.customerId ?? null, s.subscriptionId === null ? 1 : 0, s.subscriptionId ?? null, userId);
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

/** Runs fn once for every user (background jobs). */
export async function forEachUser(fn: (u: User, plan: Plan) => Promise<unknown>) {
  for (const u of listUsers()) {
    await runAs(u, () => fn(u, activePlan(u))).catch((e) => console.error(`[vintify] job failed for ${u.id}:`, e));
  }
}
