import { withUser } from "@/lib/auth";
import { setProOpen } from "@/lib/pro-sales";

export const runtime = "nodejs";

/** Owner only: { on: true } lets people buy Pro, { on: false } pauses new sign-ups. */
export const POST = withUser(async (req: Request, _ctx, me) => {
  if (!me.is_admin) return Response.json({ error: "Not allowed" }, { status: 403 });
  const { on } = (await req.json().catch(() => ({}))) as { on?: unknown };
  if (typeof on !== "boolean") return Response.json({ error: "Say on or off" }, { status: 400 });
  setProOpen(on);
  return Response.json({ ok: true, on });
});
