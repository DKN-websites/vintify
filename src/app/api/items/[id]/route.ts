import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import type { ListingDraft } from "@/lib/types";
import { deleteItem, getItem, updateItem } from "@/lib/items";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser(async (_: Request, { params }: Ctx) => {
  const item = getItem((await params).id);
  return item ? NextResponse.json(item) : NextResponse.json({ error: "We couldn't find that. It may have been deleted. Refresh the page." }, { status: 404 });
});

export const PATCH = withUser(async (req: Request, { params }: Ctx) => {
  const body = await req.json();
  const allowed = ["attributes", "pricing", "listings", "notes"] as const;
  const patch = Object.fromEntries(allowed.filter((k) => k in body).map((k) => [k, body[k]]));
  const { id } = await params;
  if (Array.isArray(body.listings)) {
    // A cleared price must never be saved as £0. An item that never had a price can still have its text edited.
    const saved = getItem(id)?.listings;
    const bad = (body.listings as ListingDraft[]).find((l) => !(typeof l.price === "number" && l.price > 0) && l.price !== saved?.find((s) => s.platform === l.platform)?.price);
    if (bad) return NextResponse.json({ error: "Enter a price above £0." }, { status: 400 });
  }
  try {
    return NextResponse.json(updateItem(id, patch));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 404 });
  }
});

export const DELETE = withUser(async (_: Request, { params }: Ctx) => {
  deleteItem((await params).id);
  return NextResponse.json({ ok: true });
});
