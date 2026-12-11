import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { listDeals, type Deal } from "@/lib/deals";

export const runtime = "nodejs";

export const GET = withUser(async (req: Request) => {
  const s = new URL(req.url).searchParams.get("status") as Deal["status"] | "active" | null;
  return NextResponse.json(listDeals(s ?? undefined));
});
