import Stripe from "stripe";
import { PLANS, isPaidPlanId, type PaidPlanId } from "./plans";
import { findUserByCustomer, getUser, isPaying, setSubscription, type User } from "./users";

/**
 * Stripe subscriptions. Checkout takes the payment, the Customer Portal lets people change card,
 * switch plan or cancel, and the webhook keeps each user's plan in step with Stripe.
 */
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
  setSubscription(user.id, { plan: user.plan, status: user.plan_status, periodEnd: user.period_end, customerId: c.id });
  return c.id;
}

/**
 * Starts a subscription (Stripe Checkout URL), or switches plan on an existing one in place,
 * with the price difference prorated. Returns where to send the browser.
 */
export async function startCheckout(user: User, plan: PaidPlanId, origin: string): Promise<{ url: string }> {
  if (demoBilling()) {
    setSubscription(user.id, { plan, status: "active", periodEnd: new Date(Date.now() + 30 * 86400_000).toISOString() });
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

  const session = await s.checkout.sessions.create({
    mode: "subscription",
    customer: await customerFor(user),
    client_reference_id: user.id,
    line_items: [{ price, quantity: 1 }],
    subscription_data: { metadata: { vintify_user: user.id, plan } },
    allow_promotion_codes: true,
    success_url: `${origin}/billing?status=success`,
    cancel_url: `${origin}/billing?status=cancelled`,
  });
  return { url: session.url! };
}

/** Ends a subscription straight away (used when someone deletes their account). */
export async function cancelNow(subscriptionId: string) {
  if (stripeConfigured()) await stripe().subscriptions.cancel(subscriptionId);
}

/** Stripe's hosted page for changing card, viewing invoices or cancelling. */
export async function portalUrl(user: User, origin: string) {
  if (!user.stripe_customer_id) throw new Error("No billing account yet. Choose a plan first.");
  const p = await stripe().billingPortal.sessions.create({ customer: user.stripe_customer_id, return_url: `${origin}/billing` });
  return p.url;
}

/** Copies a Stripe subscription's state onto the matching user. */
function syncSubscription(sub: Stripe.Subscription, userIdHint?: string | null) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const user = (userIdHint && getUser(userIdHint)) || (sub.metadata?.vintify_user && getUser(sub.metadata.vintify_user)) || findUserByCustomer(customerId);
  if (!user) return null;
  const item = sub.items.data[0];
  const plan = planFromPrice(item?.price) ?? (isPaidPlanId(sub.metadata?.plan) ? sub.metadata.plan : null);
  const ended = sub.status === "canceled" || sub.status === "incomplete_expired";
  setSubscription(user.id, {
    plan: ended ? null : plan,
    status: sub.status,
    periodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
    customerId,
    subscriptionId: ended ? null : sub.id,
  });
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
      syncSubscription(event.data.object);
      break;
  }
  return event.type;
}

/** Monthly recurring revenue across paying users, in pence (admin page). */
export function mrrPence(users: User[]) {
  return users.filter(isPaying).reduce((s, u) => s + PLANS[u.plan].pricePence, 0);
}
