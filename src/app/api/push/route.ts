import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { withUser } from "@/lib/auth";
import { pushEndpointOk, pushPublicKey, removePush, savePush, sendPush } from "@/lib/push";

export const runtime = "nodejs";
const endpoint = z.string().max(1000).refine(pushEndpointOk, "Unknown alert service");
const schema = z.object({ endpoint, keys: z.object({ p256dh: z.string().regex(/^[\w-]{80,100}=*$/), auth: z.string().regex(/^[\w-]{20,30}=*$/) }) });

export const GET = withUser(async () => NextResponse.json({ key: pushPublicKey() }));

/** Switches alerts on for this browser and sends a first one, so the seller can see it works. */
export const POST = withUser(async (req, _ctx, user) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "This browser's alerts aren't supported." }, { status: 400 });
  savePush(parsed.data.endpoint, parsed.data.keys.p256dh, parsed.data.keys.auth);
  const sent = await sendPush(user.id, { title: "Vintify alerts are on", body: "You'll hear about sales and when to post or freshen up a listing.", href: "/selling", tag: "vintify-on" });
  return NextResponse.json({ ok: true, sent });
});

export const DELETE = withUser(async (req) => {
  const parsed = z.object({ endpoint: z.string().max(1000) }).safeParse(await req.json().catch(() => null));
  if (parsed.success) removePush(parsed.data.endpoint);
  return NextResponse.json({ ok: true });
});
