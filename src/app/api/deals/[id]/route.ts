import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { setDealStatus } from "@/lib/deals";

export const runtime = "nodejs";

export const PATCH = withUser(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { status } = await req.json();
  if (!["new", "saved", "dismissed", "bought"].includes(status)) return NextResponse.json({ error: "That didn't go through. Refresh the page and try again." }, { status: 400 });
  const d = setDealStatus((await params).id, status);
  return d ? NextResponse.json(d) : NextResponse.json({ error: "We couldn't find that. It may have been deleted. Refresh the page." }, { status: 404 });
});
