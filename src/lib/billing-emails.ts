import { db } from "./db";
import { sendOnce } from "./email";
import { PLANS, gbp } from "./plans";
import { contactEmail, siteUrl, traderAddress, traderName } from "./site";
import { isPaying, type User } from "./users";

/**
 * The emails UK subscription rules ask for: what was agreed, a reminder about every six months that payments
 * carry on, and a note when it ends. Each goes out once.
 */
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
const price = (u: User) => gbp(PLANS[u.plan ?? "pro"].pricePence);
const name = (u: User) => `Vintify ${PLANS[u.plan ?? "pro"].name}`;
const sign = () => ["", [traderName(), "Vintify"].filter(Boolean).join(", "), traderAddress(), contactEmail(), siteUrl()].filter((x, i) => i === 0 || x).join("\n");
const cancelHow = () => `Cancel any time: ${siteUrl()}/billing, then "Cancel plan".`;

export function sendWelcome(u: User) {
  return sendOnce(`start:${u.stripe_subscription_id}`, u.id, {
    to: u.email, subject: "Your Vintify Pro subscription",
    text: `Thanks for subscribing. Please keep this email, it's your record of what you agreed.

${name(u)}: ${PLANS[u.plan ?? "pro"].features.join("; ")}.
Price: ${price(u)}, taken today and then every month until you cancel.${u.period_end ? `\nNext payment: ${day(u.period_end)}.` : ""}

${cancelHow()} You keep Pro until the end of the month you've paid for, and there's no minimum term.

Changed your mind? You have 14 days from today to cancel and get your money back. You asked us to start straight away, so we keep a share for the days you had. Use "Cancel plan" on the billing page, or email us.

We'll remind you about your payments roughly every six months, a week before a payment.

Terms: ${siteUrl()}/terms
${sign()}`,
  });
}

export function sendEnding(u: User, endsAt: string, subscriptionId: string, refundPence?: number) {
  const past = Date.parse(endsAt) <= Date.now() + 60_000;
  return sendOnce(`end:${subscriptionId}:${past ? "now" : endsAt.slice(0, 10)}`, u.id, {
    to: u.email, subject: "Your Vintify Pro subscription is cancelled",
    text: `${past ? `Your subscription ended on ${day(endsAt)}.` : `Your subscription is cancelled. It ends on ${day(endsAt)}, and you can use Pro until then.`} We won't take any more payments.
${refundPence ? `\nYou cancelled within 14 days, so we'll refund ${gbp(refundPence)} to your card within 14 days.\n` : ""}
Your account stays open on the Free plan, with your items still in it.
${sign()}`,
  });
}

export function sendPaymentFailed(u: User) {
  return sendOnce(`failed:${u.stripe_subscription_id}:${u.period_end}`, u.id, {
    to: u.email, subject: "Your Vintify payment didn't go through",
    text: `We couldn't take your ${price(u)} payment for ${name(u)}. Your bank may have refused it, or your card may have expired.

Update your card here: ${siteUrl()}/billing
We'll try again over the next few days. If it still doesn't work, your account goes back to the Free plan.
${sign()}`,
  });
}

/** A week before a payment, if the last reminder (or the start) was five months ago or more. That covers each six-month period. */
export async function sendRenewalReminder(u: User) {
  if (!isPaying(u) || u.cancel_at || !u.period_end || !u.subscribed_at) return;
  const due = Date.parse(u.period_end) - Date.now();
  if (due <= 0 || due > 7 * 86400_000) return;
  const last = (db.prepare("SELECT MAX(at) at FROM sent_emails WHERE user_id = ? AND key LIKE 'remind:%'").get(u.id) as { at: string | null }).at;
  const since = Math.max(Date.parse(u.subscribed_at), last ? Date.parse(last.replace(" ", "T") + "Z") : 0);
  if (Date.now() - since < 150 * 86400_000) return;
  await sendOnce(`remind:${u.stripe_subscription_id}:${u.period_end.slice(0, 10)}`, u.id, {
    to: u.email, subject: `Reminder: your ${price(u)} Vintify payment is on ${day(u.period_end)}`,
    text: `You've subscribed to ${name(u)} since ${day(u.subscribed_at)}. Your next payment of ${price(u)} is on ${day(u.period_end)}, and then every month until you cancel.

If you want to keep it, you don't need to do anything.
${cancelHow()} To avoid the next payment, cancel before ${day(u.period_end)}.
${sign()}`,
  });
}
