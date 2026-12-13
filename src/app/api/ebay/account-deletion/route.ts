import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/**
 * eBay Marketplace Account Deletion notifications (required to activate production API keys).
 * GET answers eBay's endpoint challenge. POST: when someone closes their eBay account, eBay tells us,
 * and Vintify deletes the eBay sign-in it kept for them (token, username, eBay user id). Vintify keeps
 * no other data about eBay users.
 *
 * eBay checks sha256(challenge_code + verification token + endpoint URL), where the endpoint is
 * exactly what was typed into eBay's form. Set EBAY_DELETION_ENDPOINT if that differs from
 * APP_URL + /api/ebay/account-deletion (for example www. or a trailing slash).
 */
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim();

function endpointFor(req: Request) {
  const explicit = clean(process.env.EBAY_DELETION_ENDPOINT);
  if (explicit) return explicit;
  const app = clean(process.env.APP_URL).replace(/\/$/, "");
  if (app) return `${app}/api/ebay/account-deletion`;
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host");
  return `${h.get("x-forwarded-proto") || "https"}://${host}/api/ebay/account-deletion`;
}

export async function GET(req: Request) {
  const challenge = new URL(req.url).searchParams.get("challenge_code");
  const token = clean(process.env.EBAY_VERIFICATION_TOKEN);
  if (!token) return NextResponse.json({ error: "EBAY_VERIFICATION_TOKEN isn't set on the server." }, { status: 500 });
  if (!challenge) return NextResponse.json({ error: "Missing challenge_code. eBay adds this when you press Save on its notifications page." }, { status: 400 });
  const challengeResponse = createHash("sha256").update(challenge).update(token).update(endpointFor(req)).digest("hex");
  return NextResponse.json({ challengeResponse }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { notification?: { data?: { username?: string; userId?: string } } } | null;
  const d = body?.notification?.data;
  const ids = [d?.userId, d?.username].filter((x): x is string => typeof x === "string" && x.length > 0 && x.length < 200 && x !== "connected");
  if (ids.length) {
    const users = db.prepare(
      `SELECT DISTINCT user_id FROM user_settings WHERE (key = 'ebay_user_id' AND value IN (${ids.map(() => "?").join(",")}))
         OR (key = 'ebay_username' AND value IN (${ids.map(() => "?").join(",")}))`
    ).all(...ids, ...ids) as { user_id: string }[];
    for (const u of users) db.prepare("DELETE FROM user_settings WHERE user_id = ? AND key LIKE 'ebay\\_%' ESCAPE '\\' AND key != 'ebay_postcode'").run(u.user_id);
  }
  return new NextResponse(null, { status: 200 });
}
