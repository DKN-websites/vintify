import { createHash } from "crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * eBay Marketplace Account Deletion notifications (required to activate production API keys).
 * GET answers eBay's endpoint challenge; POST acknowledges notices. Vintify stores no data about
 * other eBay users (only the owner's own token), so there is nothing to delete.
 */
export async function GET(req: Request) {
  const challenge = new URL(req.url).searchParams.get("challenge_code");
  const token = process.env.EBAY_VERIFICATION_TOKEN;
  const endpoint = `${process.env.APP_URL?.replace(/\/$/, "")}/api/ebay/account-deletion`;
  if (!challenge || !token) return NextResponse.json({ error: "Not configured" }, { status: 400 });
  const challengeResponse = createHash("sha256").update(challenge).update(token).update(endpoint).digest("hex");
  return NextResponse.json({ challengeResponse });
}

export async function POST() {
  return new NextResponse(null, { status: 200 });
}
