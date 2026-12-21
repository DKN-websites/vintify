import { generateVAPIDKeys, sendNotification } from "web-push";
import { db } from "./db";
import { uid } from "./context";

/**
 * Alerts on phones and computers (Web Push). Each browser that switches alerts on gives us an address
 * at its own push service; messages to it are encrypted. The signing keys are made once and kept in the database.
 */
export interface PushMessage { title: string; body: string; href: string }

/** Only the browsers' own push services, so a made-up address can't make the server call anything else. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function pushEndpointOk(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.test(u.hostname);
  } catch { return false; }
}

function keys(): { publicKey: string; privateKey: string } {
  const read = () => db.prepare("SELECT value FROM app_keys WHERE key = 'vapid'").get() as { value: string } | undefined;
  if (!read()) db.prepare("INSERT OR IGNORE INTO app_keys (key, value) VALUES ('vapid', ?)").run(JSON.stringify(generateVAPIDKeys()));
  return JSON.parse(read()!.value);
}
export const pushPublicKey = () => keys().publicKey;

export function savePush(endpoint: string, p256dh: string, auth: string) {
  // The newest account to use this browser gets its alerts.
  db.prepare(`INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`).run(endpoint, uid(), p256dh, auth);
  // Keep the ten newest per account.
  db.prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint NOT IN (SELECT endpoint FROM push_subscriptions WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 10)").run(uid(), uid());
}
export function removePush(endpoint: string) {
  db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?").run(endpoint, uid());
}

export async function sendPush(userId: string, msg: PushMessage & { tag?: string }) {
  const subs = db.prepare("SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?").all(userId) as { endpoint: string; p256dh: string; auth: string }[];
  if (!subs.length) return 0;
  const site = process.env.APP_URL?.startsWith("https://") ? process.env.APP_URL : "https://vintify.uk";
  const vapidDetails = { subject: site, ...keys() };
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { vapidDetails, TTL: 12 * 3600, timeout: 10_000 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(s.endpoint); // switched off in the browser
      else console.error("[vintify] push failed", code ?? (e as Error).message);
    }
  }));
  return sent;
}

/** Sends after the current work finishes, and only if the notification was really saved. */
export function pushLater(userId: string, notificationId: string, msg: PushMessage) {
  setImmediate(() => {
    if (db.prepare("SELECT 1 FROM notifications WHERE id = ?").get(notificationId))
      sendPush(userId, { ...msg, tag: notificationId }).catch((e) => console.error("[vintify] push failed", e));
  });
}
