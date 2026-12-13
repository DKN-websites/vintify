import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { withUser } from "@/lib/auth";
import { saveStats } from "@/lib/listing-helper";
import { PLATFORMS } from "@/lib/types";

export const runtime = "nodejs";

const count = z.number().int().min(0).max(1_000_000).nullable();
const schema = z.object({ platform: z.enum(PLATFORMS), views: count, likes: count });

/** Views and likes the seller read off their own listing. */
export const POST = withUser(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter views and likes as whole numbers." }, { status: 400 });
  try {
    return NextResponse.json(saveStats((await params).id, parsed.data.platform, parsed.data.views, parsed.data.likes));
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg === "Item not found" ? 404 : 409 });
  }
});
