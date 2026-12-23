import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { withUser } from "@/lib/auth";
import { CONDITIONS } from "@/lib/conditions";
import { setMoney } from "@/lib/profit";
import { PLATFORMS, type Condition } from "@/lib/types";
import { deleteItem, getItem, updateItem } from "@/lib/items";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

const text = z.string().max(500);
const schema = z.object({
  attributes: z.object({
    brand: text, item_type: text, category: text, gender: text, size: text, colour: text, material: text, era: text, model_name: text, search_query: text,
    condition: z.enum(CONDITIONS.map((c) => c.id) as [Condition, ...Condition[]]),
    flaws: z.array(text).max(50), style_keywords: z.array(text).max(50), confidence: z.number(),
  }),
  listings: z.array(z.object({
    platform: z.enum(PLATFORMS), title: text, description: z.string().max(10_000), price: z.number(),
    hashtags: z.array(text).max(50), fields: z.record(z.string(), z.string().max(1000)),
  })).max(PLATFORMS.length),
  notes: z.string().max(5000).nullable(),
  paid: z.number().min(0).max(100_000).nullable(),
}).partial();

export const GET = withUser(async (_: Request, { params }: Ctx) => {
  const item = getItem((await params).id);
  return item ? NextResponse.json(item) : NextResponse.json({ error: "We couldn't find that. It may have been deleted. Refresh the page." }, { status: 404 });
});

export const PATCH = withUser(async (req: Request, { params }: Ctx) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That didn't save. Check what you typed and try again." }, { status: 400 });
  const { paid, ...patch } = parsed.data;
  const { id } = await params;
  if (patch.listings) {
    // A cleared price must never be saved as £0. An item that never had a price can still have its text edited.
    const saved = getItem(id)?.listings;
    const bad = patch.listings.find((l) => !(l.price > 0) && l.price !== saved?.find((s) => s.platform === l.platform)?.price);
    if (bad) return NextResponse.json({ error: "Enter a price above £0." }, { status: 400 });
  }
  try {
    const item = updateItem(id, patch);
    if (paid === undefined) return NextResponse.json(item);
    setMoney(`item:${id}`, { paid });
    return NextResponse.json(getItem(id));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 404 });
  }
});

export const DELETE = withUser(async (_: Request, { params }: Ctx) => {
  deleteItem((await params).id);
  return NextResponse.json({ ok: true });
});
