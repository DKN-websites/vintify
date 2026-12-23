import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { withUser } from "@/lib/auth";
import { answerPageListing } from "@/lib/selling-board";

export const runtime = "nodejs";
const schema = z.object({ action: z.enum(["sold", "removed"]), price: z.number().nonnegative().max(100_000).nullish(), paid: z.number().nonnegative().max(100_000).nullish() });

/** The seller says a listing from their Vinted or Depop page sold, or that they took it down. */
export const POST = withUser(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That didn't go through. Refresh the page and try again." }, { status: 400 });
  const ok = await answerPageListing((await params).id, parsed.data.action, parsed.data.price, parsed.data.paid);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Listing not found" }, { status: 404 });
});
