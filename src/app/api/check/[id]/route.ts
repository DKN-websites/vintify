import { withUser } from "@/lib/auth";
import { deleteCheck } from "@/lib/check";

export const runtime = "nodejs";

export const DELETE = withUser<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  return deleteCheck((await params).id) ? Response.json({ ok: true }) : Response.json({ error: "We couldn't find that. It may have been deleted. Refresh the page." }, { status: 404 });
});
