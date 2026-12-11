import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { markRead } from "@/lib/notify";

export const runtime = "nodejs";

export const PATCH = withUser(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  markRead((await params).id);
  return NextResponse.json({ ok: true });
});
