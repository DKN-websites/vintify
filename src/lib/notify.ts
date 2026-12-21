import { nanoid } from "nanoid";
import { db } from "./db";
import { uid } from "./context";
import { pushLater } from "./push";

export type NotificationType = "deal" | "sale" | "delist" | "stale" | "reminder" | "system";
export interface Notification { id: string; type: NotificationType; title: string; body: string | null; href: string | null; created_at: string; read_at: string | null }

/** Creates a notification. With a dedupe key, the same event is only ever notified once. */
export function notify(type: NotificationType, title: string, body?: string, href?: string, dedupeKey?: string) {
  const id = nanoid(10);
  const r = db.prepare("INSERT OR IGNORE INTO notifications (id, user_id, type, title, body, href, dedupe_key) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    id, uid(), type, title, body ?? null, href ?? null, dedupeKey ?? null
  );
  // Selling alerts also go to phones and browsers that asked for them. Deals stay in the app so they don't flood you.
  if (r.changes && ["sale", "delist", "stale", "reminder"].includes(type)) pushLater(uid(), id, { title, body: body ?? "", href: href ?? "/notifications" });
}

export function listNotifications(limit = 100): Notification[] {
  return db.prepare("SELECT id, type, title, body, href, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?").all(uid(), limit) as Notification[];
}

export function unreadCount(): number {
  return (db.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL").get(uid()) as { n: number }).n;
}

export function markRead(id?: string) {
  if (id) db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE id = ? AND user_id = ? AND read_at IS NULL").run(id, uid());
  else db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL").run(uid());
}
