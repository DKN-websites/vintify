import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { COOKIE, cookieOptions, createSession } from "@/lib/session";
import { createUser, findUserByEmail, isOwnerEmail, ownerExists, signupsOpen } from "@/lib/users";
import { failed, limited } from "../_limit";

export const runtime = "nodejs";
const Body = z.object({ email: z.email().max(200), password: z.string().min(8, "Use at least 8 characters.").max(200) });

export async function POST(req: Request) {
  if (!signupsOpen()) return NextResponse.json({ error: "Sign-ups are closed right now." }, { status: 403 });
  if (limited(req)) return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 });
  if (!ownerExists() && !isOwnerEmail(parsed.data.email))
    return NextResponse.json({ error: "Vintify is opening soon. Sign-ups aren't open yet." }, { status: 403 });
  if (findUserByEmail(parsed.data.email)) {
    failed(req);
    return NextResponse.json({ error: "That email already has an account. Sign in instead." }, { status: 409 });
  }
  const user = createUser(parsed.data.email, parsed.data.password);
  const s = await createSession(user.id);
  const res = NextResponse.json({ ok: true, admin: !!user.is_admin });
  res.cookies.set(COOKIE, s.value, cookieOptions(s.maxAge));
  return res;
}
