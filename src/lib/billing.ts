import Stripe from "stripe";
import { runAs } from "./context";
import { notify } from "./notify";
import { PLANS, gbp, isPaidPlanId, type PaidPlanId } from "./plans";
import { sendEnding, sendPaymentFailed, sendWelcome } from "./billing-emails";
import { findUserByCustomer, getUser, isComp, isPaying, listUsers, setSubscription, type User } from "./users";

/**
 * Stripe subscriptions. Checkout takes the payment, the Customer Portal lets people change card,
 * switch plan or cancel, and the webhook keeps each user's plan in step with Stripe.
 */
/** Real money, not Stripe's test area. */
export const stripeLive = () => /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY ?? "");
export const stripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY);
/** Without Stripe keys outside production, plans can be switched on for free to try the app. */
export const demoBilling = () => !stripeConfigured() && process.env.NODE_ENV !== "production";

let client: Stripe | null = null;
function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("Payments aren't set up yet (STRIPE_SECRET_KEY is missing).");
  return (client ??= new Stripe(process.env.STRIPE_SECRET_KEY));
}

const LOOKUP: Record<PaidPlanId, string> = { base: "vintify_base_monthly", pro: "vintify_pro_monthly" };
const priceCache = new Map<PaidPlanId, string>();

/**
 * The Stripe price for a plan: STRIPE_PRICE_BASE / STRIPE_PRICE_PRO if set, otherwise the price
 * with our lookup key, created (with its product) the first time it's needed.
 */
async function priceFor(plan: PaidPlanId): Promise<string> {
  const env = plan === "base" ? process.env.STRIPE_PRICE_BASE : process.env.STRIPE_PRICE_PRO;
  if (env) return env;
  const hit = priceCache.get(plan);
  if (hit) return hit;
  const s = stripe();
  const found = await s.prices.list({ lookup_keys: [LOOKUP[plan]], active: true, limit: 1 });
  let id = found.data[0]?.id;
  const p = PLANS[plan];
  const description = p.features.slice(0, 3).join(" · ");
  if (id) {
    // Checkout shows this text, so keep it matching what the plan includes now.
    const productId = found.data[0].product as string;
    await s.products.update(productId, { description }).catch((e) => console.error("[vintify] couldn't update the plan description in Stripe", e));
  } else {
    const product = await s.products.create({ name: `Vintify ${p.name}`, description, metadata: { plan } });
    const price = await s.prices.create({
      product: product.id, currency: "gbp", unit_amount: p.pricePence, recurring: { interval: "month" },
      lookup_key: LOOKUP[plan], metadata: { plan },
    });
    id = price.id;
  }
  priceCache.set(plan, id);
  return id;
}

function planFromPrice(price: Stripe.Price | string | null | undefined): PaidPlanId | null {
  if (!price || typeof price === "string") return null;
  const m = price.metadata?.plan ?? (price.lookup_key === LOOKUP.base ? "base" : price.lookup_key === LOOKUP.pro ? "pro" : null);
  if (isPaidPlanId(m)) return m;
  if (price.id === process.env.STRIPE_PRICE_BASE) return "base";
  if (price.id === process.env.STRIPE_PRICE_PRO) return "pro";
  return null;
}

async function customerFor(user: User): Promise<string> {
  if (user.stripe_customer_id) return user.stripe_customer_id;
  const c = await stripe().customers.create({ email: user.email, metadata: { vintify_user: user.id } });
  setSubscription(user.id, { plan: user.plan, status: user.plan_status, periodEnd: user.period_end, cancelAt: user.cancel_at, subscribedAt: user.subscribed_at, customerId: c.id });
  return c.id;
}

/**
 * Starts a subscription (Stripe Checkout URL), or switches plan on an existing one in place,
 * with the price difference prorated. Returns where to send the browser.
 */
export async function startCheckout(user: User, plan: PaidPlanId, origin: string): Promise<{ url: string }> {
  if (demoBilling()) {
    setSubscription(user.id, { plan, status: "active", periodEnd: new Date(Date.now() + 30 * 86400_000).toISOString(), subscribedAt: new Date().toISOString() });
    return { url: "/billing?status=success&demo=1" };
  }
  const s = stripe();
  const price = await priceFor(plan);

  if (user.stripe_subscription_id && user.plan_status && ["active", "trialing", "past_due"].includes(user.plan_status)) {
    const sub = await s.subscriptions.retrieve(user.stripe_subscription_id);
    const item = sub.items.data[0];
    const updated = await s.subscriptions.update(sub.id, {
      items: [{ id: item.id, price }],
      proration_behavior: "always_invoice",
      cancel_at_period_end: false,
      metadata: { vintify_user: user.id, plan },
    });
    syncSubscription(updated, user.id);
    return { url: "/billing?status=switched" };
  }

  const customer = await customerFor(user);
  // Someone who has just paid might press the button again before Stripe has told us. Never let them pay twice.
  const already = (await s.subscriptions.list({ customer, status: "all", limit: 20 })).data.find((x) => LIVE.has(x.status));
  if (already) {
    syncSubscription(already, user.id);
    if (already.status === "unpaid" || already.status === "paused") return { url: await portalUrl({ ...user, stripe_customer_id: customer }, origin) }; // sort the old one out first
    return { url: "/billing?status=success" };
  }

  const session = await s.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: user.id,
    line_items: [{ price, quantity: 1 }],
    // They ticked the box on the billing page asking us to start inside the 14-day cancellation period.
    subscription_data: { metadata: { vintify_user: user.id, plan, start_now_agreed_at: new Date().toISOString() } },
    allow_promotion_codes: true,
    success_url: `${origin}/billing?status=success`,
    cancel_url: `${origin}/billing?status=cancelled`,
  });
  return { url: session.url! };
}

const LIVE = new Set<string>(["active", "trialing", "past_due", "unpaid", "paused"]);

/**
 * Ends everything a customer is paying for straight away (used when someone deletes their account).
 * Throws if Stripe can't be reached, so an account is never deleted while its card is still being charged.
 */
export async function cancelEverything(user: User) {
  if (!user.stripe_customer_id) return;
  const s = stripe();
  for (const sub of (await s.subscriptions.list({ customer: user.stripe_customer_id, status: "all", limit: 100 })).data) {
    if (!LIVE.has(sub.status) && sub.status !== "incomplete") continue;
    await s.subscriptions.cancel(sub.id);
    if (sub.status !== "incomplete") await sendEnding(user, new Date().toISOString(), sub.id);
  }
}

export const COOLING_OFF_DAYS = 14;
/** Whether someone can still change their mind and get money back. The day they subscribed doesn't count. */
export const inCoolingOff = (u: User) => !!u.subscribed_at && Date.now() < Date.parse(u.subscribed_at.slice(0, 10)) + (COOLING_OFF_DAYS + 1) * 86400_000;

/**
 * Cancels a plan. Normally it runs to the end of the month already paid for. Inside the first 14 days people can
 * instead stop now and get back what they paid, less a share for the days they had.
 */
export async function cancelPlan(user: User, stopNow: boolean): Promise<{ endsAt: string; refundPence: number }> {
  if (!isPaying(user)) throw new CancelError("You don't have a paid plan to cancel.");
  if (stopNow && !inCoolingOff(user)) throw new CancelError("The 14 days for a refund have passed. You can still cancel at the end of the month.");
  if (demoBilling()) {
    const endsAt = stopNow ? new Date().toISOString() : user.period_end!;
    setSubscription(user.id, stopNow ? { plan: null, status: "canceled", periodEnd: null } : { plan: user.plan, status: user.plan_status, periodEnd: endsAt, cancelAt: endsAt, subscribedAt: user.subscribed_at });
    return { endsAt, refundPence: 0 };
  }
  if (!user.stripe_subscription_id) throw new CancelError("We couldn't find your subscription. Please contact us.");
  const s = stripe();
  if (!stopNow) {
    const sub = await s.subscriptions.update(user.stripe_subscription_id, { cancel_at_period_end: true });
    syncSubscription(sub, user.id);
    return { endsAt: endOf(sub) ?? new Date().toISOString(), refundPence: 0 };
  }
  const now = Date.now();
  const paid = (await s.invoices.list({ subscription: user.stripe_subscription_id, status: "paid", limit: 10 })).data.reduce((sum, i) => sum + i.amount_paid, 0);
  const start = Date.parse(user.subscribed_at!), end = Date.parse(user.period_end ?? "") || start + 30 * 86400_000;
  const refundPence = Math.round(paid * Math.min(1, Math.max(0, (end - now) / (end - start))));
  const sub = await s.subscriptions.cancel(user.stripe_subscription_id);
  await sendEnding(user, new Date().toISOString(), sub.id, refundPence);
  syncSubscription(sub, user.id);
  if (refundPence) tellOwner(user, refundPence);
  return { endsAt: new Date().toISOString(), refundPence };
}
export class CancelError extends Error {}

/** Refunds are sent by the owner in Stripe, so a mistake here can never pay out money by itself. */
function tellOwner(user: User, refundPence: number) {
  const owner = listUsers().find((u) => u.is_admin);
  if (owner) runAs(owner, () => notify("sale", `Refund ${gbp(refundPence)} to ${user.email}`, `They cancelled Pro within 14 days. Refund it in Stripe (Customers, then their last payment) within 14 days.`, "/notifications", `refund:${user.stripe_subscription_id}`));
}

/** Stripe's hosted page for changing card, viewing invoices or cancelling. */
export async function portalUrl(user: User, origin: string) {
  if (!user.stripe_customer_id) throw new Error("No billing account yet. Choose a plan first.");
  const p = await stripe().billingPortal.sessions.create({ customer: user.stripe_customer_id, return_url: `${origin}/billing` });
  return p.url;
}

/** When a cancelled subscription stops, or null if it carries on. Stripe records this in two ways. */
function endOf(sub: Stripe.Subscription): string | null {
  const at = sub.cancel_at ?? (sub.cancel_at_period_end ? sub.items.data[0]?.current_period_end : null);
  return at ? new Date(at * 1000).toISOString() : null;
}

/** Copies a Stripe subscription's state onto the matching user, and sends the emails that go with a change. */
function syncSubscription(sub: Stripe.Subscription, userIdHint?: string | null) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const user = (userIdHint && getUser(userIdHint)) || (sub.metadata?.vintify_user && getUser(sub.metadata.vintify_user)) || findUserByCustomer(customerId);
  if (!user) return null;
  // News about an old or unfinished subscription mustn't switch off the one they're using, or free access.
  if (!LIVE.has(sub.status) && (isComp(user) || (isPaying(user) && user.stripe_subscription_id !== sub.id))) return user.id;
  const item = sub.items.data[0];
  const plan = planFromPrice(item?.price) ?? (isPaidPlanId(sub.metadata?.plan) ? sub.metadata.plan : null);
  const ended = sub.status === "canceled" || sub.status === "incomplete_expired";
  setSubscription(user.id, {
    plan: ended ? null : plan,
    status: sub.status,
    periodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
    cancelAt: ended ? null : endOf(sub),
    subscribedAt: ended ? null : new Date(sub.start_date * 1000).toISOString(),
    customerId,
    subscriptionId: ended ? null : sub.id,
  });
  // In the background, so slow email never holds up Stripe. Each is only ever sent once.
  const now = getUser(user.id)!;
  if (sub.status === "active" && Date.now() - sub.start_date * 1000 < 3 * 86400_000) void sendWelcome(now);
  if (sub.status === "past_due") void sendPaymentFailed(now);
  if (!ended && now.cancel_at) void sendEnding(now, now.cancel_at, sub.id);
  if (ended && sub.status === "canceled" && !user.cancel_at && isPaying(user)) void sendEnding(user, new Date().toISOString(), sub.id);
  return user.id;
}

/** Verifies and applies a Stripe webhook. Throws if the signature is wrong. */
export async function handleWebhook(raw: string, signature: string | null) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not set.");
  const event = stripe().webhooks.constructEvent(raw, signature ?? "", secret);
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode === "subscription" && session.subscription) {
        const sub = await stripe().subscriptions.retrieve(typeof session.subscription === "string" ? session.subscription : session.subscription.id);
        syncSubscription(sub, session.client_reference_id);
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      // Events can arrive late or out of order, so use what Stripe says now.
      syncSubscription(await stripe().subscriptions.retrieve(event.data.object.id));
      break;
  }
  return event.type;
}

/** Monthly recurring revenue across paying users, in pence (admin page). */
export function mrrPence(users: User[]) {
  return users.filter(isPaying).reduce((s, u) => s + PLANS[u.plan].pricePence, 0);
}
