import { absUrl } from "@/lib/url";
import { withUser } from "@/lib/auth";
import { NextResponse } from "next/server";
import { authorizeUrl, sellConfigured } from "@/lib/ebay";

export const GET = withUser(async (req: Request) => {
  if (!sellConfigured()) return NextResponse.redirect(absUrl(req, "/settings?ebay=not_configured"));
  const state = crypto.randomUUID();
  const res = NextResponse.redirect(authorizeUrl(state));
  res.cookies.set("ebay_oauth_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 600, path: "/" });
  return res;
});
