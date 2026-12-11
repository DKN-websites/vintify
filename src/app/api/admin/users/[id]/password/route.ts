import crypto from "crypto";
import { withUser } from "@/lib/auth";
import { getUser, setPassword } from "@/lib/users";

export const runtime = "nodejs";

/** Owner only: sets a temporary password for a customer who's locked out, and returns it once. */
export const POST = withUser<{ params: Promise<{ id: string }> }>(async (_req, { params }, me) => {
  if (!me.is_admin) return Response.json({ error: "Not allowed" }, { status: 403 });
  const target = getUser((await params).id);
  if (!target) return Response.json({ error: "Not found" }, { status: 404 });
  const temp = crypto.randomBytes(9).toString("base64url");
  setPassword(target.id, temp);
  return Response.json({ email: target.email, password: temp });
});
