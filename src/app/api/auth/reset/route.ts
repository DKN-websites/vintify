import { NextResponse } from "next/server";
import { COOKIE, cookieOptions, createSession } from "@/lib/session";
import { setPassword, useResetToken as takeResetToken } from "@/lib/users";
import { count, ipOf, over, TOO_MANY } from "../_limit";

export const runtime = "nodejs";

/** Sets a new password from an emailed link, signs out every other device, and signs this one in. */
export async function POST(req: Request) {
  const byIp = `reset:${ipOf(req)}`;
  if (over(byIp, 10)) return NextResponse.json({ error: TOO_MANY }, { status: 429 });
  const { token, password } = await req.json().catch(() => ({}));
  if (typeof password !== "string" || password.length < 8 || password.length > 200) return NextResponse.json({ error: "Use at least 8 characters." }, { status: 400 });
  const userId = typeof token === "string" ? takeResetToken(token) : null;
  if (!userId) {
    count(byIp, 15);
    return NextResponse.json({ error: "This link has expired or was already used. Ask for a new one." }, { status: 400 });
  }
  setPassword(userId, password);
  const s = await createSession(userId);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, s.value, cookieOptions(s.maxAge));
  return res;
}
