import { NextResponse } from "next/server";
import { disconnect } from "@/lib/ebay";

export const runtime = "nodejs";
export async function POST() {
  disconnect();
  return NextResponse.json({ ok: true });
}
