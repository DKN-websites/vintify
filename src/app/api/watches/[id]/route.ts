import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { deleteWatch, scanWatch, type Watch } from "@/lib/deals";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_: Request, { params }: Ctx) {
  deleteWatch((await params).id);
  return NextResponse.json({ ok: true });
}

/** Scan this watch now. */
export async function POST(_: Request, { params }: Ctx) {
  const w = db.prepare("SELECT * FROM watches WHERE id = ?").get((await params).id) as Watch | undefined;
  if (!w) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    return NextResponse.json(await scanWatch(w));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
