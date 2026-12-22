import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { withUser } from "@/lib/auth";
import { cancelReminder, listReminders, setReminder } from "@/lib/listing-helper";
import { PLATFORMS } from "@/lib/types";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ platform: z.enum(PLATFORMS), kind: z.enum(["post", "repost"]).default("post"), at: z.string().max(40).nullish() });

export const GET = withUser(async (_req: Request, { params }: Ctx) => NextResponse.json({ reminders: listReminders((await params).id) }));

/** Remind me to post (or freshen this up) at the next good time, or at `at`. */
export const POST = withUser(async (req: Request, { params }: Ctx) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That didn't go through. Refresh the page and try again." }, { status: 400 });
  try {
    return NextResponse.json({ reminders: setReminder((await params).id, parsed.data.platform, parsed.data.kind, parsed.data.at) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
});

export const DELETE = withUser(async (req: Request, { params }: Ctx) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That didn't go through. Refresh the page and try again." }, { status: 400 });
  return NextResponse.json({ reminders: cancelReminder((await params).id, parsed.data.platform, parsed.data.kind) });
});
