import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { COOKIE, cookieOptions, createSession } from "@/lib/session";
import { createUser, findUserByEmail, isOwnerEmail, ownerExists, signupsOpen } from "@/lib/users";
import { botCheck, NOT_HUMAN } from "@/lib/turnstile";
import { sendGreeting } from "@/lib/welcome-email";
import { count, ipOf, over, TOO_MANY } from "../_limit";

export const runtime = "nodejs";
const Body = z.object({ email: z.email().max(200), password: z.string().min(8, "Use at least 8 characters.").max(200) });

export async function POST(req: Request) {
  if (!signupsOpen()) return NextResponse.json({ error: "Sign-ups are closed right now." }, { status: 403 });
  // Five new accounts an hour from one place is plenty for a household, and slows down anyone making them in bulk.
  const made = `signup:${ipOf(req)}`, tried = `signup-try:${ipOf(req)}`;
  if (over(made, 5) || over(tried, 10)) return NextResponse.json({ error: TOO_MANY }, { status: 429 });
  const body = await req.json().catch(() => null);
  const parsed = Body.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 });
  if (!ownerExists() && !isOwnerEmail(parsed.data.email))
    return NextResponse.json({ error: "Vintify is opening soon. Sign-ups aren't open yet." }, { status: 403 });
  const check = await botCheck(body.botToken, ipOf(req));
  if (check === "missing" || check === "failed") return NextResponse.json({ error: NOT_HUMAN }, { status: 400 });
  if (findUserByEmail(parsed.data.email)) {
    count(tried, 15);
    return NextResponse.json({ error: "That email already has an account. Sign in instead." }, { status: 409 });
  }
  const user = createUser(parsed.data.email, parsed.data.password);
  count(made, 60);
  void sendGreeting(user); // not waited for: a slow email shouldn't hold up signing up
  const s = await createSession(user.id);
  const res = NextResponse.json({ ok: true, admin: !!user.is_admin });
  res.cookies.set(COOKIE, s.value, cookieOptions(s.maxAge));
  return res;
}
