import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { setDealStatus } from "@/lib/deals";

export const runtime = "nodejs";

export const PATCH = withUser(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { status } = await req.json();
  if (!["new", "saved", "dismissed", "bought"].includes(status)) return NextResponse.json({ error: "Bad status" }, { status: 400 });
  const d = setDealStatus((await params).id, status);
  return d ? NextResponse.json(d) : NextResponse.json({ error: "Not found" }, { status: 404 });
});
