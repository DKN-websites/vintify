import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai";
import { ebayEnabled } from "@/lib/pricing";

export const GET = withUser(async () => {
  return NextResponse.json({ ai: aiEnabled(), ebay: ebayEnabled() });
});
