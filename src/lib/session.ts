/**
 * Owner login. A signed cookie (HMAC-SHA256 via Web Crypto, so it works in middleware too).
 * The secret is derived from VINTIFY_PASSWORD plus SESSION_SECRET, so changing the password
 * signs everyone out.
 */
export const COOKIE = "vintify_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function key() {
  const secret = `${process.env.SESSION_SECRET ?? ""}:${process.env.VINTIFY_PASSWORD ?? ""}`;
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export function authConfigured() {
  return Boolean(process.env.VINTIFY_PASSWORD);
}

/** In development with no password set, the app is open. In production a password is required. */
export function authRequired() {
  return authConfigured() || process.env.NODE_ENV === "production";
}

export async function createSession(): Promise<{ value: string; maxAge: number }> {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const sig = b64url(await crypto.subtle.sign("HMAC", await key(), enc.encode(String(exp))));
  return { value: `${exp}.${sig}`, maxAge: MAX_AGE };
}

export async function verifySession(value: string | undefined): Promise<boolean> {
  if (!value || !authConfigured()) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const expected = b64url(await crypto.subtle.sign("HMAC", await key(), enc.encode(exp)));
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

export async function checkPassword(input: string): Promise<boolean> {
  const real = process.env.VINTIFY_PASSWORD;
  if (!real) return false;
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(input)), crypto.subtle.digest("SHA-256", enc.encode(real))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
