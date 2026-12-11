import { NextResponse } from "next/server";
import { createDefaultPolicies } from "@/lib/ebay";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { postage } = await req.json().catch(() => ({}));
  const p = Number(postage);
  if (!(p >= 0 && p < 100)) return NextResponse.json({ error: "Enter the postage price buyers pay, e.g. 3.49." }, { status: 400 });
  try {
    return NextResponse.json(await createDefaultPolicies(p));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
