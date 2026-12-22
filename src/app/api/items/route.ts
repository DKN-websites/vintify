import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { createItem, listItems } from "@/lib/items";
import { TOO_BIG, uploadTooBig } from "@/lib/photo";
import { itemsUsedThisMonth } from "@/lib/users";

export const runtime = "nodejs";

export const GET = withUser(async () => {
  return NextResponse.json(listItems());
});

export const POST = withUser(async (req: Request, _ctx, _user, plan) => {
  if (plan && itemsUsedThisMonth() >= plan.itemsPerMonth)
    return NextResponse.json({ error: `You've used all ${plan.itemsPerMonth} items on ${plan.name} this month.${plan.id === "base" ? " Upgrade to Pro for 150 a month." : " Your allowance resets on the 1st."}`, upgrade: plan.id === "base" }, { status: 402 });
  if (uploadTooBig(req)) return NextResponse.json({ error: TOO_BIG }, { status: 413 });
  const form = await req.formData();
  const files = form.getAll("photos").filter((f): f is File => f instanceof File).slice(0, 12);
  if (!files.length) return NextResponse.json({ error: "Upload at least one photo." }, { status: 400 });
  try {
    const { item, skipped } = await createItem(files);
    return NextResponse.json({ ...item, skipped });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
});
