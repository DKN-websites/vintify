/**
 * Signed session cookie "<userId>.<expiry>.<signature>" (HMAC-SHA256 via Web Crypto, so the
 * middleware can check it too). Changing SESSION_SECRET signs everyone out.
 */
export const COOKIE = "vintify_session";
export const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Production needs a real secret. Development falls back to a fixed one so it just runs. */
export function sessionConfigured() {
  return Boolean(process.env.SESSION_SECRET) || process.env.NODE_ENV !== "production";
}
const secret = () => process.env.SESSION_SECRET || "vintify-dev-secret-change-me";

async function key() {
  return crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
const sign = async (data: string) => b64url(await crypto.subtle.sign("HMAC", await key(), enc.encode(data)));

export async function createSession(userId: string): Promise<{ value: string; maxAge: number }> {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  return { value: `${userId}.${exp}.${await sign(`${userId}.${exp}`)}`, maxAge: MAX_AGE };
}

/** Returns the user id if the cookie is valid and unexpired. */
export async function verifySession(value: string | undefined | null): Promise<string | null> {
  if (!value || !sessionConfigured()) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  if (!userId || Number(exp) < Date.now() / 1000) return null;
  const expected = await sign(`${userId}.${exp}`);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0 ? userId : null;
}

/** When a (valid) cookie was issued, in unix seconds. Changing the password ends every sign-in from before it. */
export const issuedAt = (value: string) => Number(value.split(".")[1]) - MAX_AGE;

export const cookieOptions = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", maxAge, path: "/" });
