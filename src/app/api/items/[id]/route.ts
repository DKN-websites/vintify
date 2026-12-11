import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { deleteItem, getItem, updateItem } from "@/lib/items";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser(async (_: Request, { params }: Ctx) => {
  const item = getItem((await params).id);
  return item ? NextResponse.json(item) : NextResponse.json({ error: "Not found" }, { status: 404 });
});

export const PATCH = withUser(async (req: Request, { params }: Ctx) => {
  const body = await req.json();
  const allowed = ["attributes", "pricing", "listings", "notes"] as const;
  const patch = Object.fromEntries(allowed.filter((k) => k in body).map((k) => [k, body[k]]));
  try {
    return NextResponse.json(updateItem((await params).id, patch));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 404 });
  }
});

export const DELETE = withUser(async (_: Request, { params }: Ctx) => {
  deleteItem((await params).id);
  return NextResponse.json({ ok: true });
});
