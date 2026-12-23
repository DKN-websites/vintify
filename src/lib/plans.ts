/** Subscription plans. Prices are what Stripe charges; limits are enforced in the app (src/lib/allowance.ts). */
export type PaidPlanId = "base" | "pro";
export type PlanId = "free" | PaidPlanId;

export interface Plan {
  id: PlanId;
  name: string;
  pricePence: number;
  period: "week" | "month";     // how often the limits below start again
  items: number;                // new items (photos → AI identify → listings). 0 = not included
  checks: number | "shared";    // Fakeometer checks. "shared" = they come out of the items allowance
  searches: number | null;      // marketplace searches. null = no limit
  watches: number;              // deal-finder saved searches
  scanMinutes: number | null;   // how often saved searches are checked. null = only when the user asks
  features: string[];
}

/** What people can choose today. */
export const FREE: Plan = {
  id: "free",
  name: "Free",
  pricePence: 0,
  period: "week",
  items: 0,
  checks: 0,
  searches: 5,
  watches: 3,
  scanMinutes: null,
  features: ["5 searches a week for clothes to flip", "A deal score and expected profit on what you find", "Save the good ones for later", "A profit tracker for everything you buy and sell"],
};
export const PRO: Plan = {
  id: "pro",
  name: "Pro",
  pricePence: 1400,
  period: "week",
  items: 10,
  checks: 20,
  searches: null,
  watches: 20,
  scanMinutes: 30,
  features: [
    "List 10 items a week, with photos, prices and descriptions done for you",
    "20 Fakeometer checks a week",
    "Unlimited searches",
    "20 saved searches, checked every 30 minutes, with deal alerts",
    "Form filling for Vinted and Depop on a computer, and posting to eBay business accounts",
    "Warnings so you never sell the same item twice",
  ],
};

/** No longer sold. People who subscribed before the free plan keep what they signed up for. */
export const BASE: Plan = { id: "base", name: "Base", pricePence: 500, period: "month", items: 40, checks: "shared", searches: null, watches: 3, scanMinutes: 180, features: [] };
/** Pro as it was first sold. Early subscribers keep it, and the owner uses it. */
export const EARLY_PRO: Plan = { ...PRO, period: "month", items: 150, checks: "shared" };

export const PLANS: Record<PlanId, Plan> = { free: FREE, base: BASE, pro: PRO };

export const isPaidPlanId = (p: unknown): p is PaidPlanId => p === "base" || p === "pro";
export const gbp = (pence: number) => `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;
/** Max AI runs (identify / rewrite listings) per item, so one item can't be regenerated endlessly. */
export const AI_CALLS_PER_ITEM = 6;
