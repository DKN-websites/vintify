import { NextResponse } from "next/server";
import { listDeals, type Deal } from "@/lib/deals";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("status") as Deal["status"] | "active" | null;
  return NextResponse.json(listDeals(s ?? undefined));
}
