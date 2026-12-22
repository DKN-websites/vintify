import type { Platform } from "./types";

/**
 * Per-platform listing rules and fee estimates.
 * Limits and fees change often: check them against each platform's seller help pages
 * before relying on them. Values here are editable defaults, not official numbers.
 */
export interface PlatformRules {
  name: string;
  titleMax: number;            // 0 = platform has no separate title field
  descriptionMax: number;
  hashtags: boolean;
  tone: string;
  sellUrl: string;             // page where the user creates a listing by hand
  searchUrl: (q: string) => string;
  automation: "official_api" | "manual_assist";
  feeEstimate: (price: number) => number;  // seller-side fee estimate, in listing currency
  feeNote: string;
}

export const PLATFORM_RULES: Record<Platform, PlatformRules> = {
  ebay: {
    name: "eBay",
    titleMax: 80,
    descriptionMax: 4000,
    hashtags: false,
    tone: "Keyword-rich, factual title (brand, item, size, colour, key feature). Clear structured description with measurements placeholders, condition and flaws.",
    sellUrl: "https://www.ebay.co.uk/sl/sell",
    searchUrl: (q) => `https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`,
    automation: "official_api",
    // Business seller, clothing, no Shop (ebay.co.uk help id=4809, checked 22 Dec 2026): 11.9% + 0.35% + 30p or 40p an order, plus VAT.
    feeEstimate: (p) => +((p * 0.1225 + (p <= 10 ? 0.3 : 0.4)) * 1.2).toFixed(2),
    feeNote: "eBay charges business sellers about 15% plus up to 48p an order on clothes, VAT included. Private sellers of their own things usually pay nothing.",
  },
  vinted: {
    name: "Vinted",
    titleMax: 60,
    descriptionMax: 2000,
    hashtags: true,
    tone: "Short, friendly title (brand + item + key detail). Casual description, honest condition, a few relevant hashtags at the end.",
    sellUrl: "https://www.vinted.co.uk/items/new",
    searchUrl: (q) => `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(q)}&order=newest_first`,
    automation: "manual_assist",
    feeEstimate: () => 0,
    feeNote: "Sellers pay no fee; the buyer pays Vinted's buyer protection fee.",
  },
  depop: {
    name: "Depop",
    titleMax: 0,
    descriptionMax: 1000,
    hashtags: true,
    tone: "Description-led (first line acts as the title). Trend-aware, style keywords and era, up to 5 hashtags.",
    sellUrl: "https://www.depop.com/products/create/",
    searchUrl: (q) => `https://www.depop.com/search/?q=${encodeURIComponent(q)}`,
    automation: "manual_assist",
    feeEstimate: (p) => +(p * 0.033 + 0.2).toFixed(2),
    feeNote: "Depop has no selling fee in the UK, but taking the payment costs about 3.3% plus 20p.",
  },
};
