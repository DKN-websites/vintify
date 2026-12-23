import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { deleteEntry, editEntry } from "@/lib/profit";
import { BAD, entrySchema } from "../_schema";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ ref: string }> };
const missing = () => NextResponse.json({ error: "We couldn't find that. It may have been deleted. Refresh the page." }, { status: 404 });

export const PATCH = withUser(async (req: Request, { params }: Ctx) => {
  const parsed = entrySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: BAD }, { status: 400 });
  return editEntry(decodeURIComponent((await params).ref), parsed.data) ? NextResponse.json({ ok: true }) : missing();
});

export const DELETE = withUser(async (_: Request, { params }: Ctx) =>
  deleteEntry(decodeURIComponent((await params).ref)) ? NextResponse.json({ ok: true }) : missing());
