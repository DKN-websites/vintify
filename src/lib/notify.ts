import { nanoid } from "nanoid";
import { db } from "./db";
import { uid } from "./context";

export type NotificationType = "deal" | "delist" | "stale" | "reminder" | "system";
export interface Notification { id: string; type: NotificationType; title: string; body: string | null; href: string | null; created_at: string; read_at: string | null }

/** Creates a notification. With a dedupe key, the same event is only ever notified once. */
export function notify(type: NotificationType, title: string, body?: string, href?: string, dedupeKey?: string) {
  db.prepare("INSERT OR IGNORE INTO notifications (id, user_id, type, title, body, href, dedupe_key) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    nanoid(10), uid(), type, title, body ?? null, href ?? null, dedupeKey ?? null
  );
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
