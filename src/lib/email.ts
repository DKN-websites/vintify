import { db } from "./db";
import { contactEmail } from "./site";

/** Emails to customers, sent through Resend (resend.com). Until RESEND_API_KEY and EMAIL_FROM are set, nothing is sent. */
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim(); // quotes and spaces pasted into Railway
const apiKey = () => clean(process.env.RESEND_API_KEY);
const from = () => clean(process.env.EMAIL_FROM);
export const emailConfigured = () => Boolean(apiKey() && from());

export interface Email { to: string; subject: string; text: string; html?: string }

export async function sendEmail(m: Email) {
  if (!emailConfigured()) throw new Error("Email isn't set up (RESEND_API_KEY and EMAIL_FROM).");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: from(), to: [m.to], subject: m.subject, text: m.text, ...(m.html ? { html: m.html } : {}), ...(contactEmail() ? { reply_to: contactEmail() } : {}) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend refused the email (${res.status}): ${(await res.text()).slice(0, 300)}`);
}

/** Sends a notice once per key. If sending fails, the key is freed so a later try can send it. Never throws. */
export async function sendOnce(key: string, userId: string, m: Email) {
  if (!emailConfigured()) return false;
  if (!db.prepare("INSERT OR IGNORE INTO sent_emails (key, user_id) VALUES (?, ?)").run(key, userId).changes) return false;
  try {
    await sendEmail(m);
    return true;
  } catch (e) {
    db.prepare("DELETE FROM sent_emails WHERE key = ?").run(key);
    console.error("[vintify] email failed", key, (e as Error).message);
    return false;
  }
}
