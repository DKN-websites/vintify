import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { spendSearch } from "@/lib/allowance";
import { db } from "@/lib/db";
import { uid } from "@/lib/context";
import { deleteWatch, scanWatch, type Watch } from "@/lib/deals";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export const DELETE = withUser(async (_: Request, { params }: Ctx) => {
  deleteWatch((await params).id);
  return NextResponse.json({ ok: true });
});

/** Scan this watch now. */
export const POST = withUser(async (_: Request, { params }: Ctx, _user, plan) => {
  const w = db.prepare("SELECT * FROM watches WHERE id = ? AND user_id = ?").get((await params).id, uid()) as Watch | undefined;
  if (!w) return NextResponse.json({ error: "We couldn't find that. It may have been deleted. Refresh the page." }, { status: 404 });
  const refused = spendSearch(plan, w.query);
  if (refused) return refused;
  try {
    return NextResponse.json(await scanWatch(w));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
});
