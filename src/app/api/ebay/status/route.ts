import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/db";
import { accountType, connectedUser, getPolicies, type AccountType, type PolicyState, sellConfigured, sellConnected } from "@/lib/ebay";

export const runtime = "nodejs";

export const GET = withUser(async () => {
  const connected = sellConnected();
  let state: PolicyState | null = null, type: AccountType | null = null, error: string | null = null;
  if (connected) {
    try {
      type = await accountType();
      if (type !== "INDIVIDUAL") state = await getPolicies();
    } catch (e) { error = (e as Error).message; }
  }
  return NextResponse.json({
    configured: sellConfigured(), connected, username: connectedUser(), accountType: type, postcode: getSetting("ebay_postcode") ?? process.env.EBAY_POSTCODE ?? "",
    policies: state?.policies ?? null, missing: state?.missing ?? [], options: state?.options ?? { postage: [], returns: [] }, error, lastSalesCheck: getSetting("ebay_sales_since"),
  });
});

/** Save settings (postcode). */
export const POST = withUser(async (req: Request) => {
  const { postcode } = await req.json();
  const pc = String(postcode ?? "").trim().toUpperCase();
  if (!/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/.test(pc)) return NextResponse.json({ error: "That doesn't look like a UK postcode. Enter it in full, such as SW1A 1AA." }, { status: 400 });
  setSetting("ebay_postcode", pc);
  setSetting("ebay_location_ok", null);
  return NextResponse.json({ ok: true, postcode: pc });
});
