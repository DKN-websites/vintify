import { handleWebhook } from "@/lib/billing";

export const runtime = "nodejs";

/** Stripe → Vintify. Point a webhook endpoint at https://vintify.uk/api/stripe/webhook. */
export async function POST(req: Request) {
  try {
    const type = await handleWebhook(await req.text(), req.headers.get("stripe-signature"));
    return Response.json({ received: true, type });
  } catch (e) {
    console.error("[vintify] stripe webhook rejected:", (e as Error).message);
    return Response.json({ error: "Invalid webhook" }, { status: 400 });
  }
}
