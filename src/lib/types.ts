export const PLATFORMS = ["vinted", "ebay", "depop"] as const;
export type Platform = (typeof PLATFORMS)[number];

export type Condition = "new_with_tags" | "new_without_tags" | "very_good" | "good" | "satisfactory";

export interface ItemAttributes {
  brand: string;
  item_type: string;          // e.g. "hoodie", "jeans"
  category: string;           // e.g. "Men > Tops > Hoodies & sweatshirts"
  gender: string;             // men | women | unisex | kids
  size: string;               // as seen on label, or "unknown"
  colour: string;
  material: string;
  condition: Condition;
  flaws: string[];            // visible defects, kept honest
  style_keywords: string[];
  era: string;                // e.g. "Y2K", "90s", "modern"
  model_name: string;         // specific product/model if identifiable, else ""
  search_query: string;       // best query for finding comparables
  confidence: number;         // 0..1
}

export interface Comparable {
  platform: Platform | "other";
  title: string;
  price: number;
  currency: string;
  condition?: string;
  url: string;
  image?: string;
  sold: boolean;
}

export interface PricingResult {
  currency: string;
  source: "ebay_api" | "demo";
  query: string;
  comparables: Comparable[];
  stats: { count: number; low: number; median: number; high: number };
  suggested_price: number;
  quick_sale_price: number;
  max_price: number;
  manual_check_links: { platform: Platform; url: string }[];
  notes: string[];
  checked_at: string;
}

export interface ListingDraft {
  platform: Platform;
  title: string;
  description: string;
  price: number;
  hashtags: string[];
  fields: Record<string, string>;   // category, size, brand, condition, colour, parcel size, etc.
}
