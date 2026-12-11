import { NextResponse } from "next/server";
import { aiEnabled } from "@/lib/ai";
import { ebayEnabled } from "@/lib/pricing";

export async function GET() {
  return NextResponse.json({ ai: aiEnabled(), ebay: ebayEnabled() });
}
