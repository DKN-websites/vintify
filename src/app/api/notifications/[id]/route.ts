import { NextResponse } from "next/server";
import { markRead } from "@/lib/notify";

export const runtime = "nodejs";

export async function PATCH(_: Request, { params }: { params: Promise<{ id: string }> }) {
  markRead((await params).id);
  return NextResponse.json({ ok: true });
}
