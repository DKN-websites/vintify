/**
 * eBay seller integration through eBay's official Sell APIs:
 *  - OAuth sign-in (authorization code grant) so Vintify can act for the seller's account
 *  - Inventory API: create inventory item → offer → publish (a live listing), withdraw to end it
 *  - Account API: business policies (postage, payment, returns)
 *  - Taxonomy API: category suggestions and required item specifics
 *  - Fulfillment API: new orders, used to detect sales and trigger delist alerts
 */
import { getSetting, setSetting } from "./db";
import { EBAY_ENV, MARKETPLACE, ebayKeys, ebayToken } from "./pricing";
import type { ItemAttributes } from "./types";

const AUTH_HOST = EBAY_ENV.includes("sandbox") ? "auth.sandbox.ebay.com" : "auth.ebay.com";
const API = `https://${EBAY_ENV}`;
const SCOPES = [
  "https://api.ebay.com/oauth/api_scope",
  "https://api.ebay.com/oauth/api_scope/sell.inventory",
  "https://api.ebay.com/oauth/api_scope/sell.account",
  "https://api.ebay.com/oauth/api_scope/sell.fulfillment",
  "https://api.ebay.com/oauth/api_scope/commerce.identity.readonly",
];
const LOCATION_KEY = "vintify-default";
const CATEGORY_TREE = process.env.EBAY_CATEGORY_TREE_ID || "3"; // 3 = eBay UK

export class EbayError extends Error {
  constructor(message: string, public status = 400, public details?: unknown) { super(message); }
}

/** The RuName (eBay's name for the redirect URL), with stray quotes and spaces removed. */
const runame = () => (process.env.EBAY_RUNAME ?? "").trim().replace(/^["']|["']$/g, "").trim();

export function sellConfigured() {
  return Boolean(ebayKeys().id && ebayKeys().secret && runame());
}
export function sellConnected() {
  return Boolean(getSetting("ebay_refresh_token"));
}
export function connectedUser() {
  return getSetting("ebay_username");
}

// ---------------- OAuth ----------------
export function authorizeUrl(state: string) {
  const u = new URL(`https://${AUTH_HOST}/oauth2/authorize`);
  u.searchParams.set("client_id", ebayKeys().id);
  u.searchParams.set("redirect_uri", runame());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES.join(" "));
  u.searchParams.set("state", state);
  return u.toString();
}

const basic = () => "Basic " + Buffer.from(`${ebayKeys().id}:${ebayKeys().secret}`).toString("base64");

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch(`${API}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: basic(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  const j = await res.json();
  if (!res.ok) {
    if (body.grant_type === "refresh_token" && j.error === "invalid_grant") throw new EbayError("Your eBay sign-in has run out. Go to Settings, press Disconnect, then Connect eBay to sign in again.", 401, j);
    throw new EbayError(j.error_description || "eBay sign-in failed", res.status, j);
  }
  return j as { access_token: string; expires_in: number; refresh_token?: string; refresh_token_expires_in?: number };
}

export async function exchangeCode(code: string) {
  const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: runame() });
  setSetting("ebay_refresh_token", t.refresh_token!);
  setSetting("ebay_access_token", JSON.stringify({ v: t.access_token, exp: Date.now() + t.expires_in * 1000 }));
  if (t.refresh_token_expires_in) setSetting("ebay_refresh_expires", String(Date.now() + t.refresh_token_expires_in * 1000));
  setSetting("ebay_account_type", null);
  setSetting("ebay_policy_choice", null);
  if (!(await readIdentity(t.access_token))) setSetting("ebay_username", "connected");
}

/** Saves the eBay user name and whether it's a private or business account. */
async function readIdentity(token: string): Promise<boolean> {
  try {
    const me = await fetch(`https://${EBAY_ENV.replace("api.", "apiz.")}/commerce/identity/v1/user/`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) });
    if (!me.ok) return false;
    const j = await me.json();
    setSetting("ebay_username", j.username ?? "connected");
    if (j.userId) setSetting("ebay_user_id", String(j.userId));
    if (j.accountType === "BUSINESS" || j.accountType === "INDIVIDUAL") setSetting("ebay_account_type", j.accountType);
    return true;
  } catch { return false; }
}

export type AccountType = "BUSINESS" | "INDIVIDUAL";
/**
 * eBay UK only lets business sellers use tools like Vintify to post, and people who buy to resell must have
 * a business account (help page id=4710). A private account can be upgraded at any time but never goes back,
 * so only "INDIVIDUAL" is asked for again. Null means eBay didn't tell us.
 */
export async function accountType(): Promise<AccountType | null> {
  if (getSetting("ebay_account_type") !== "BUSINESS") await readIdentity(await userToken());
  return getSetting("ebay_account_type") as AccountType | null;
}

export function disconnect() {
  for (const k of ["ebay_refresh_token", "ebay_access_token", "ebay_refresh_expires", "ebay_username", "ebay_user_id", "ebay_policies", "ebay_location_ok", "ebay_account_type", "ebay_policy_choice"]) setSetting(k, null);
}

async function userToken(): Promise<string> {
  const cached = getSetting("ebay_access_token");
  if (cached) {
    const { v, exp } = JSON.parse(cached);
    if (exp > Date.now() + 120_000) return v;
  }
  const refresh = getSetting("ebay_refresh_token");
  if (!refresh) throw new EbayError("Connect your eBay account in Settings first.", 401);
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: refresh, scope: SCOPES.join(" ") });
  setSetting("ebay_access_token", JSON.stringify({ v: t.access_token, exp: Date.now() + t.expires_in * 1000 }));
  return t.access_token;
}

async function call<T = unknown>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await userToken()}`,
      "Content-Type": "application/json",
      "Content-Language": "en-GB",
      "Accept-Language": "en-GB",
      "X-EBAY-C-MARKETPLACE-ID": MARKETPLACE,
      ...extra,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const j = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const e = j?.errors?.[0];
    if (JSON.stringify(j ?? "").includes(NOT_OPTED_IN)) throw new EbayError("eBay is still switching on postage and returns settings for your account. This can take up to a day, so please try again later.", res.status, j);
    throw new EbayError(e ? `eBay said: “${e.message}${e.longMessage && e.longMessage !== e.message ? ` ${e.longMessage}` : ""}”` : `eBay had a problem (${res.status}). Please try again in a few minutes.`, res.status, j);
  }
  return j as T;
}

// ---------------- Policies and location ----------------
const NOT_OPTED_IN = "not eligible for Business Policy";
export interface PolicyOption { id: string; name: string; detail: string }
export interface Policies { fulfillmentPolicyId: string; paymentPolicyId: string; returnPolicyId: string }
export interface PolicyState {
  policies: Policies | null;                                   // null until all three exist
  missing: string[];                                           // "postage", "payment", "returns" or "opt_in"
  options: { postage: PolicyOption[]; returns: PolicyOption[] };
}
interface Choice { postage?: string; returns?: string }
const savedChoice = (): Choice => JSON.parse(getSetting("ebay_policy_choice") ?? "{}");
export const choosePolicies = (c: Choice) => setSetting("ebay_policy_choice", JSON.stringify({ ...savedChoice(), ...c }));

export async function getPolicies(): Promise<PolicyState> {
  const m = `marketplace_id=${MARKETPLACE}`;
  type F = { fulfillmentPolicyId: string; name: string; shippingOptions?: { optionType?: string; shippingServices?: { freeShipping?: boolean; shippingCost?: { value: string } }[] }[] };
  type R = { returnPolicyId: string; name: string; returnsAccepted?: boolean; returnPeriod?: { value: number }; returnShippingCostPayer?: string };
  try {
    const [f, p, r] = await Promise.all([
      call<{ fulfillmentPolicies?: F[] }>("GET", `/sell/account/v1/fulfillment_policy?${m}`),
      call<{ paymentPolicies?: { paymentPolicyId: string }[] }>("GET", `/sell/account/v1/payment_policy?${m}`),
      call<{ returnPolicies?: R[] }>("GET", `/sell/account/v1/return_policy?${m}`),
    ]);
    const postage = (f.fulfillmentPolicies ?? []).map((x) => {
      const s = x.shippingOptions?.find((o) => o.optionType !== "INTERNATIONAL")?.shippingServices?.[0];
      return { id: x.fulfillmentPolicyId, name: x.name, detail: s?.freeShipping ? "free postage for the buyer" : s?.shippingCost ? `buyer pays £${Number(s.shippingCost.value).toFixed(2)}` : "" };
    });
    // Business sellers have to take returns, so a "no returns" policy doesn't count.
    const returns = (r.returnPolicies ?? []).filter((x) => x.returnsAccepted).map((x) => ({
      id: x.returnPolicyId, name: x.name, detail: `${x.returnPeriod?.value ?? 30} days, ${x.returnShippingCostPayer === "BUYER" ? "buyer pays" : "you pay"} to send it back`,
    }));
    const chosen = savedChoice();
    const pick = <T,>(list: T[], id: (x: T) => string, ...wanted: (string | undefined)[]) => wanted.map((w) => (w ? list.find((x) => id(x) === w) : undefined)).find((x) => x !== undefined) ?? list[0];
    const fp = pick(postage, (x) => x.id, chosen.postage, process.env.EBAY_FULFILLMENT_POLICY_ID);
    const pp = pick(p.paymentPolicies ?? [], (x) => x.paymentPolicyId, process.env.EBAY_PAYMENT_POLICY_ID);
    const rp = pick(returns, (x) => x.id, chosen.returns, process.env.EBAY_RETURN_POLICY_ID);
    return {
      policies: fp && pp && rp ? { fulfillmentPolicyId: fp.id, paymentPolicyId: pp.paymentPolicyId, returnPolicyId: rp.id } : null,
      missing: [fp ? "" : "postage", pp ? "" : "payment", rp ? "" : "returns"].filter(Boolean),
      options: { postage, returns },
    };
  } catch (e) {
    if (e instanceof EbayError && JSON.stringify(e.details ?? "").includes(NOT_OPTED_IN)) return { policies: null, missing: ["opt_in"], options: { postage: [], returns: [] } };
    throw e;
  }
}

export interface PolicyInput { postage?: { label: string; price: number }; returns?: { days: number; paidBy: "BUYER" | "SELLER" } }
/**
 * Creates the eBay policies a business seller asked for and makes them the ones Vintify uses: a fixed
 * Royal Mail 2nd Class price, and returns (which UK business sellers must accept). Payment up front is added if missing.
 */
export async function createPolicies(input: PolicyInput): Promise<PolicyState> {
  try { await call("POST", "/sell/account/v1/program/opt_in", { programType: "SELLING_POLICY_MANAGEMENT" }); } catch { /* already opted in */ }
  const now = await getPolicies();
  const base = { marketplaceId: MARKETPLACE, categoryTypes: [{ name: "ALL_EXCLUDING_MOTORS_VEHICLES", default: true }] };
  if (input.postage) {
    const { label, price } = input.postage;
    const name = `Vintify · ${label} ${price ? `£${price.toFixed(2)}` : "free postage"}`;
    const id = now.options.postage.find((x) => x.name === name)?.id ?? (await call<{ fulfillmentPolicyId: string }>("POST", "/sell/account/v1/fulfillment_policy", {
      ...base, name, handlingTime: { value: 2, unit: "DAY" },
      shippingOptions: [{ costType: "FLAT_RATE", optionType: "DOMESTIC", shippingServices: [{ sortOrder: 1, shippingServiceCode: "UK_RoyalMailSecondClassStandard", shippingCost: { value: price.toFixed(2), currency: "GBP" }, freeShipping: price === 0 }] }],
    })).fulfillmentPolicyId;
    choosePolicies({ postage: id });
  }
  if (now.missing.includes("payment") || now.missing.includes("opt_in"))
    await call("POST", "/sell/account/v1/payment_policy", { ...base, name: "Vintify · Immediate payment", immediatePay: true });
  if (input.returns) {
    const { days, paidBy } = input.returns;
    const name = `Vintify · ${days} day returns, ${paidBy === "BUYER" ? "buyer" : "seller"} pays postage`;
    const id = now.options.returns.find((x) => x.name === name)?.id ?? (await call<{ returnPolicyId: string }>("POST", "/sell/account/v1/return_policy", {
      ...base, name, returnsAccepted: true, returnPeriod: { value: days, unit: "DAY" }, refundMethod: "MONEY_BACK", returnShippingCostPayer: paidBy,
    })).returnPolicyId;
    choosePolicies({ returns: id });
  }
  return getPolicies();
}

export async function ensureLocation() {
  if (getSetting("ebay_location_ok") === LOCATION_KEY) return;
  const postcode = getSetting("ebay_postcode") || process.env.EBAY_POSTCODE;
  if (!postcode) throw new EbayError("Add your postcode in Settings first. eBay shows buyers roughly where the item is coming from.");
  try {
    await call("GET", `/sell/inventory/v1/location/${LOCATION_KEY}`);
  } catch (e) {
    if (!(e instanceof EbayError) || e.status !== 404) throw e;
    await call("POST", `/sell/inventory/v1/location/${LOCATION_KEY}`, {
      location: { address: { postalCode: postcode, country: "GB" } },
      locationTypes: ["WAREHOUSE"], name: "Vintify", merchantLocationStatus: "ENABLED",
    });
  }
  setSetting("ebay_location_ok", LOCATION_KEY);
}

// ---------------- Category and item specifics ----------------
async function appCall<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${await ebayToken()}`, "Accept-Language": "en-GB" } });
  if (!res.ok) throw new EbayError(`eBay taxonomy error ${res.status}`, res.status);
  return res.json();
}

export interface CategoryOption { id: string; name: string; path: string }
export async function suggestCategories(attrs: ItemAttributes): Promise<CategoryOption[]> {
  const q = `${attrs.gender === "women" ? "womens" : attrs.gender === "men" ? "mens" : ""} ${attrs.item_type} ${attrs.brand}`.trim();
  const j = await appCall<{ categorySuggestions?: { category: { categoryId: string; categoryName: string }; categoryTreeNodeAncestors?: { categoryName: string }[] }[] }>(
    `/commerce/taxonomy/v1/category_tree/${CATEGORY_TREE}/get_category_suggestions?q=${encodeURIComponent(q)}`
  );
  return (j.categorySuggestions ?? []).slice(0, 6).map((s) => ({
    id: s.category.categoryId,
    name: s.category.categoryName,
    path: [...(s.categoryTreeNodeAncestors ?? []).map((a) => a.categoryName).reverse(), s.category.categoryName].join(" › "),
  }));
}

export interface AspectField { name: string; required: boolean; values: string[]; freeText: boolean; value: string }
export async function aspectsFor(categoryId: string, attrs: ItemAttributes): Promise<AspectField[]> {
  type A = { localizedAspectName: string; aspectConstraint: { aspectRequired?: boolean; aspectUsage?: string; aspectMode?: string }; aspectValues?: { localizedValue: string }[] };
  const j = await appCall<{ aspects?: A[] }>(`/commerce/taxonomy/v1/category_tree/${CATEGORY_TREE}/get_item_aspects_for_category?category_id=${categoryId}`);
  const guess: Record<string, string> = {
    brand: attrs.brand, size: attrs.size, colour: attrs.colour, color: attrs.colour, material: attrs.material.replace(/^likely\s+/i, ""),
    department: attrs.gender === "women" ? "Women" : attrs.gender === "men" ? "Men" : attrs.gender === "kids" ? "Kids" : "Unisex Adults",
    type: attrs.item_type, style: attrs.item_type, "size type": "Regular", "outer shell material": attrs.material.replace(/^likely\s+/i, ""),
    "product line": attrs.model_name, model: attrs.model_name, vintage: attrs.era && attrs.era !== "modern" ? "Yes" : "No",
  };
  return (j.aspects ?? [])
    .filter((a) => a.aspectConstraint.aspectRequired || a.aspectConstraint.aspectUsage === "RECOMMENDED")
    .slice(0, 14)
    .map((a) => {
      const values = (a.aspectValues ?? []).map((v) => v.localizedValue);
      const g = guess[a.localizedAspectName.toLowerCase()] ?? "";
      const match = values.find((v) => v.toLowerCase() === g.toLowerCase()) ?? values.find((v) => g && v.toLowerCase().includes(g.toLowerCase()));
      const freeText = a.aspectConstraint.aspectMode !== "SELECTION_ONLY";
      return { name: a.localizedAspectName, required: Boolean(a.aspectConstraint.aspectRequired), values: values.slice(0, 200), freeText, value: match ?? (freeText && g && !/unknown/i.test(g) ? g : "") };
    })
    .sort((a, b) => Number(b.required) - Number(a.required));
}

// ---------------- Listing ----------------
const CONDITION: Record<ItemAttributes["condition"], string> = {
  new_with_tags: "NEW",
  new_without_tags: "NEW_OTHER",
  very_good: "PRE_OWNED_EXCELLENT",
  good: "USED_EXCELLENT", // eBay's enum for condition 3000 "Pre-owned - Good"
  satisfactory: "PRE_OWNED_FAIR",
};

export interface PublishInput {
  fulfillmentPolicyId?: string; // postage chosen for this item; otherwise the usual one
  sku: string; title: string; description: string; price: number; categoryId: string;
  aspects: Record<string, string>; imageUrls: string[]; attrs: ItemAttributes;
}

export async function publishListing(p: PublishInput): Promise<{ offerId: string; listingId: string; url: string }> {
  if (!p.imageUrls.length) throw new EbayError("Add at least one photo.");
  if ((await accountType()) === "INDIVIDUAL") throw new EbayError("Your eBay account is a private one, and eBay only lets business accounts post from other apps. Use the steps below to list it yourself, or see Settings for how business accounts work.", 403);
  await ensureLocation();
  const { policies, options } = await getPolicies();
  if (!policies) throw new EbayError("Finish your eBay postage and returns setup in Settings first.");
  const postageId = options.postage.find((x) => x.id === p.fulfillmentPolicyId)?.id ?? policies.fulfillmentPolicyId;

  const html = p.description.split(/\n{2,}/).map((para) => `<p>${para.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`).join("");
  await call("PUT", `/sell/inventory/v1/inventory_item/${encodeURIComponent(p.sku)}`, {
    availability: { shipToLocationAvailability: { quantity: 1 } },
    condition: CONDITION[p.attrs.condition],
    ...(p.attrs.flaws.length && !p.attrs.condition.startsWith("new_with") ? { conditionDescription: `Flaws: ${p.attrs.flaws.join(", ")}`.slice(0, 1000) } : {}),
    product: {
      title: p.title.slice(0, 80),
      description: html,
      aspects: Object.fromEntries(Object.entries(p.aspects).filter(([, v]) => v.trim()).map(([k, v]) => [k, [v.trim()]])),
      imageUrls: p.imageUrls.slice(0, 24),
    },
  });

  const offer = {
    sku: p.sku, marketplaceId: MARKETPLACE, format: "FIXED_PRICE", availableQuantity: 1, categoryId: p.categoryId,
    listingDescription: html, merchantLocationKey: LOCATION_KEY,
    listingPolicies: { fulfillmentPolicyId: postageId, paymentPolicyId: policies.paymentPolicyId, returnPolicyId: policies.returnPolicyId },
    pricingSummary: { price: { value: p.price.toFixed(2), currency: "GBP" } },
  };
  let offerId: string;
  const existing = await call<{ offers?: { offerId: string }[] }>("GET", `/sell/inventory/v1/offer?sku=${encodeURIComponent(p.sku)}&marketplace_id=${MARKETPLACE}`).catch(() => ({ offers: [] }));
  if (existing.offers?.[0]) {
    offerId = existing.offers[0].offerId;
    await call("PUT", `/sell/inventory/v1/offer/${offerId}`, offer);
  } else {
    offerId = (await call<{ offerId: string }>("POST", "/sell/inventory/v1/offer", offer)).offerId;
  }
  const { listingId } = await call<{ listingId: string }>("POST", `/sell/inventory/v1/offer/${offerId}/publish`);
  const site = EBAY_ENV.includes("sandbox") ? "https://sandbox.ebay.co.uk" : "https://www.ebay.co.uk";
  return { offerId, listingId, url: `${site}/itm/${listingId}` };
}

/** Ends the live eBay listing (the offer stays, so it can be republished later). */
export async function endListing(offerId: string) {
  await call("POST", `/sell/inventory/v1/offer/${offerId}/withdraw`);
}

// ---------------- Sales ----------------
export interface SoldLine { orderId: string; sku: string | null; legacyItemId: string; title: string; total: string; buyer?: string }
export async function recentSales(sinceIso: string): Promise<SoldLine[]> {
  type O = { orderId: string; buyer?: { username?: string }; pricingSummary?: { total?: { value: string } }; lineItems: { sku?: string; legacyItemId: string; title: string }[] };
  const j = await call<{ orders?: O[] }>("GET", `/sell/fulfillment/v1/order?filter=${encodeURIComponent(`creationdate:[${sinceIso}..]`)}&limit=100`);
  return (j.orders ?? []).flatMap((o) => o.lineItems.map((l) => ({ orderId: o.orderId, sku: l.sku ?? null, legacyItemId: l.legacyItemId, title: l.title, total: o.pricingSummary?.total?.value ?? "", buyer: o.buyer?.username })));
}
