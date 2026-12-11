import { absUrl } from "@/lib/url";
import { withUser } from "@/lib/auth";
import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode } from "@/lib/ebay";

export const runtime = "nodejs";

/** eBay redirects here after the seller approves access (this URL is the RuName's "accept URL"). */
export const GET = withUser(async (req: NextRequest) => {
  const u = req.nextUrl;
  const back = (q: string) => NextResponse.redirect(absUrl(req, `/settings?ebay=${q}`));
  const code = u.searchParams.get("code");
  if (!code) return back("declined");
  const state = u.searchParams.get("state");
  if (!state || state !== req.cookies.get("ebay_oauth_state")?.value) return back("state_mismatch");
  try {
    await exchangeCode(code);
  } catch {
    return back("error");
  }
  const res = back("connected");
  res.cookies.set("ebay_oauth_state", "", { maxAge: 0, path: "/" });
  return res;
});
