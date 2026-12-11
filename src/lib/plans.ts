/** Subscription plans. Prices are what Stripe charges; limits are enforced in the app. */
export type PlanId = "base" | "pro";

export interface Plan {
  id: PlanId;
  name: string;
  pricePence: number;
  itemsPerMonth: number;   // new items (photos → AI identify → listings) per calendar month
  watches: number;         // deal-finder saved searches
  scanMinutes: number;     // how often the deal finder runs for this plan
  features: string[];
}

export const PLANS: Record<PlanId, Plan> = {
  base: {
    id: "base",
    name: "Base",
    pricePence: 500,
    itemsPerMonth: 40,
    watches: 3,
    scanMinutes: 180,
    features: ["40 items a month", "AI pricing, photos and listings", "One-click eBay posting", "Vinted and Depop browser extension", "3 deal-finder searches, checked every 3 hours", "Double-sell protection"],
  },
  pro: {
    id: "pro",
    name: "Pro",
    pricePence: 1400,
    itemsPerMonth: 150,
    watches: 20,
    scanMinutes: 30,
    features: ["150 items a month", "Everything in Base", "20 deal-finder searches, checked every 30 minutes", "Misspelt and underpriced listing alerts", "Priority support"],
  },
};

export const isPlanId = (p: unknown): p is PlanId => p === "base" || p === "pro";
export const gbp = (pence: number) => `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;
/** Max AI runs (identify / rewrite listings) per item, so one item can't be regenerated endlessly. */
export const AI_CALLS_PER_ITEM = 6;
