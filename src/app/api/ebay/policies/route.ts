import { NextResponse } from "next/server";
import { z } from "zod";
import { withUser } from "@/lib/auth";
import { choosePolicies, createPolicies } from "@/lib/ebay";

export const runtime = "nodejs";

const Create = z.object({
  postage: z.object({ label: z.string().trim().min(1).max(25), price: z.number().min(0).max(99.99) }).optional(),
  returns: z.object({ days: z.union([z.literal(14), z.literal(30), z.literal(60)]), paidBy: z.enum(["BUYER", "SELLER"]) }).optional(),
});
const Choose = z.object({ postage: z.string().max(40).optional(), returns: z.string().max(40).optional() });

/** Create postage and returns settings on the seller's eBay account. */
export const POST = withUser(async (req: Request) => {
  const body = Create.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Enter the postage price your buyer pays, such as 4.40, and give it a short name. For free postage, enter 0." }, { status: 400 });
  try {
    return NextResponse.json(await createPolicies(body.data));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
});

/** Pick which of the seller's existing policies Vintify uses. */
export const PATCH = withUser(async (req: Request) => {
  const body = Choose.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Choose one from the list." }, { status: 400 });
  choosePolicies(body.data);
  return NextResponse.json({ ok: true });
});
