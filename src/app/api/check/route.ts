import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { runCheck, type Source } from "@/lib/check";
import { countItemUse, itemsUsedThisMonth } from "@/lib/users";

export const runtime = "nodejs";
export const maxDuration = 120;

const SOURCES = new Set(["vinted", "depop", "ebay", "other"]);
const num = (v: FormDataEntryValue | null) => { const n = Number(String(v ?? "").replace(/[£,\s]/g, "")); return v === null || String(v).trim() === "" || !isFinite(n) || n < 0 ? null : n; };

/** Fakeometer + Worth it. Photos are checked in memory and never stored. Each check counts as one item from the monthly allowance. */
export const POST = withUser(async (req: Request, _ctx, _user, plan) => {
  if (plan && itemsUsedThisMonth() >= plan.itemsPerMonth)
    return NextResponse.json({ error: `You've used all ${plan.itemsPerMonth} items and checks on ${plan.name} this month.${plan.id === "base" ? " Upgrade to Pro for 150 a month." : " Your allowance resets on the 1st."}`, upgrade: plan.id === "base" }, { status: 402 });
  const form = await req.formData();
  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 8);
  if (!files.length) return NextResponse.json({ error: "Add at least one photo or screenshot of the item." }, { status: 400 });
  if (files.some((f) => f.size > 15 * 1024 * 1024)) return NextResponse.json({ error: "Each photo must be under 15 MB." }, { status: 400 });
  const source = String(form.get("source") ?? "vinted");
  const input = { price: num(form.get("price")), postage: num(form.get("postage")) ?? 0, source: (SOURCES.has(source) ? source : "other") as Source };
  const images = await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())));
  const result = await runCheck(images, input);
  countItemUse();
  return NextResponse.json(result);
});
