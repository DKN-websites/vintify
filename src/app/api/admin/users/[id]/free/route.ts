import { withUser } from "@/lib/auth";
import { getUser, setFreeAccess } from "@/lib/users";

export const runtime = "nodejs";

/** Owner only: { on: true } gives a customer free Pro access (e.g. friends testing), { on: false } takes it away. */
export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params }, me) => {
  if (!me.is_admin) return Response.json({ error: "Not allowed" }, { status: 403 });
  const target = getUser((await params).id);
  if (!target || target.is_admin) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { on?: unknown };
  if (typeof body.on !== "boolean") return Response.json({ error: "Say on or off" }, { status: 400 });
  if (setFreeAccess(target.id, body.on) === "paying")
    return Response.json({ error: "They're paying through Stripe, so their plan is left as it is." }, { status: 409 });
  return Response.json({ ok: true, free: body.on });
});
