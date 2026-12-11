import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { disconnect } from "@/lib/ebay";

export const runtime = "nodejs";
export const POST = withUser(async () => {
  disconnect();
  return NextResponse.json({ ok: true });
});
