/**
 * Brakes on guessing passwords and mass sign-ups, kept in memory (the site runs as one copy).
 * Cloudflare says who is really asking; the first address in x-forwarded-for can be made up by the visitor.
 */
const hits = new Map<string, { n: number; until: number }>();

export const ipOf = (req: Request) =>
  req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";

/** True once `key` has been counted `max` times in the current window. */
export function over(key: string, max: number) {
  const h = hits.get(key);
  return !!h && h.until > Date.now() && h.n >= max;
}
export function count(key: string, minutes: number) {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, h] of hits) if (h.until <= now) hits.delete(k);
  const h = hits.get(key);
  if (h && h.until > now) h.n++;
  else hits.set(key, { n: 1, until: now + minutes * 60_000 });
}
export const clear = (key: string) => hits.delete(key);
/** Sign-ins sent without Cloudflare's answer (blocked by an ad blocker, say) that we'll still look at, for the whole site. */
export const UNCHECKED = "login-unchecked", UNCHECKED_MAX = 20, UNCHECKED_MINUTES = 10;
export const TOO_MANY = "Too many attempts. Try again in a few minutes.";
