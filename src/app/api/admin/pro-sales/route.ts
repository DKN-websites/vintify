import { withUser } from "@/lib/auth";
import { setProOpen } from "@/lib/pro-sales";
import { missingForRealPayments } from "@/lib/launch";

export const runtime = "nodejs";

/** Owner only: { on: true } lets people buy Pro, { on: false } pauses new sign-ups. */
export const POST = withUser(async (req: Request, _ctx, me) => {
  if (!me.is_admin) return Response.json({ error: "Not allowed" }, { status: 403 });
  const { on } = (await req.json().catch(() => ({}))) as { on?: unknown };
  if (typeof on !== "boolean") return Response.json({ error: "Say on or off" }, { status: 400 });
  const missing = on ? missingForRealPayments() : [];
  if (missing.length) return Response.json({ error: `Before taking real payments, finish: ${missing.join(", ")}.` }, { status: 409 });
  setProOpen(on);
  return Response.json({ ok: true, on });
});
