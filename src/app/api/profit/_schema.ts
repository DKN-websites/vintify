import { z } from "zod/v4";

const money = z.number().min(0).max(100_000).nullish();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)) && s >= "2000-01-01" && s < "2100-01-01").nullish();

export const entrySchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  paid: money, costs: money, bought_at: date,
  sold_price: money, sold_on: z.enum(["vinted", "ebay", "depop", "other"]).nullish(), sold_at: date,
});
export const BAD = "Check the amounts and dates, then try again.";
