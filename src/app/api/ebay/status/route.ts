import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/db";
import { connectedUser, getPolicies, sellConfigured, sellConnected } from "@/lib/ebay";

export const runtime = "nodejs";

export const GET = withUser(async () => {
  const connected = sellConnected();
  let policies = null, missing: string[] = [], error: string | null = null;
  if (connected) {
    try { ({ policies, missing } = await getPolicies()); } catch (e) { error = (e as Error).message; }
  }
  return NextResponse.json({
    configured: sellConfigured(), connected, username: connectedUser(), postcode: getSetting("ebay_postcode") ?? process.env.EBAY_POSTCODE ?? "",
    policies, missing, error, lastSalesCheck: getSetting("ebay_sales_since"),
  });
});

/** Save settings (postcode). */
export const POST = withUser(async (req: Request) => {
  const { postcode } = await req.json();
  const pc = String(postcode ?? "").trim().toUpperCase();
  if (!/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/.test(pc)) return NextResponse.json({ error: "Enter a valid UK postcode." }, { status: 400 });
  setSetting("ebay_postcode", pc);
  setSetting("ebay_location_ok", null);
  return NextResponse.json({ ok: true, postcode: pc });
});
