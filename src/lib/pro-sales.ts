import { db } from "./db";

/**
 * Whether people can buy Pro. The owner turns it on and off on the Admin page. It starts off, because Pro needs the
 * AI (photos, listings, Fakeometer) and that needs API credit. It never affects anyone who already has Pro.
 */
export const proOpen = () =>
  (db.prepare("SELECT value FROM app_keys WHERE key = 'pro_sales'").get() as { value: string } | undefined)?.value === "open";

export function setProOpen(open: boolean) {
  db.prepare("INSERT INTO app_keys (key, value) VALUES ('pro_sales', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(open ? "open" : "paused");
}
