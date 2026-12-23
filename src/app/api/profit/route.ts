import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addEntry } from "@/lib/profit";
import { BAD, entrySchema } from "./_schema";

export const runtime = "nodejs";
const MAX_ENTRIES = 5000;

/** Adds something the seller bought or sold that isn't in Vintify. Free on every plan. */
export const POST = withUser(async (req: Request, _ctx, user) => {
  const parsed = entrySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: BAD }, { status: 400 });
  const { name, ...rest } = parsed.data;
  if (!name) return NextResponse.json({ error: "Give it a name, like Nike hoodie." }, { status: 400 });
  const { n } = db.prepare("SELECT COUNT(*) n FROM money WHERE user_id = ?").get(user.id) as { n: number };
  if (n >= MAX_ENTRIES) return NextResponse.json({ error: "Your list is full. Download it, then delete some old entries." }, { status: 409 });
  return NextResponse.json({ ref: addEntry({ name, ...rest }) });
});
