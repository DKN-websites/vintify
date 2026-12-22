import { NextResponse } from "next/server";
import { COOKIE, cookieOptions, createSession } from "@/lib/session";
import { findUserByEmail, verifyPassword } from "@/lib/users";
import { botCheck, NOT_HUMAN } from "@/lib/turnstile";
import { clear, count, ipOf, over, TOO_MANY, UNCHECKED, UNCHECKED_MAX, UNCHECKED_MINUTES } from "../_limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { email, password, botToken } = await req.json().catch(() => ({}));
  if (typeof email !== "string" || typeof password !== "string" || password.length > 200) return NextResponse.json({ error: "Wrong email or password." }, { status: 401 });
  // Five wrong tries from one place, or ten against one account from anywhere, and it waits.
  const byIp = `login:${ipOf(req)}`, byEmail = `login:${email.trim().toLowerCase().slice(0, 200)}`;
  if (over(byIp, 5) || over(byEmail, 10)) return NextResponse.json({ error: TOO_MANY }, { status: 429 });
  // A customer whose browser blocks the check can still sign in, but only a few such tries are allowed across the
  // site, so bots can't use the same door.
  const check = await botCheck(botToken, ipOf(req));
  if (check === "failed" || (check === "missing" && over(UNCHECKED, UNCHECKED_MAX))) return NextResponse.json({ error: NOT_HUMAN }, { status: 400 });
  if (check === "missing") count(UNCHECKED, UNCHECKED_MINUTES);
  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    count(byIp, 5);
    count(byEmail, 15);
    return NextResponse.json({ error: "Wrong email or password." }, { status: 401 });
  }
  clear(byIp);
  clear(byEmail);
  const s = await createSession(user.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, s.value, cookieOptions(s.maxAge));
  return res;
}
