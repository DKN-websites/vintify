import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { COOKIE, cookieOptions, createSession } from "@/lib/session";
import { passwordMatches, setPassword } from "@/lib/users";
import { clear, count, over, TOO_MANY } from "../../auth/_limit";

export const runtime = "nodejs";

/** Changes the password. Every other device is signed out. */
export const POST = withUser(async (req: Request, _ctx, user) => {
  const key = `password:${user.id}`;
  if (over(key, 5)) return NextResponse.json({ error: TOO_MANY }, { status: 429 });
  const { current, password } = await req.json().catch(() => ({}));
  if (typeof password !== "string" || password.length < 8 || password.length > 200) return NextResponse.json({ error: "Use at least 8 characters for the new password." }, { status: 400 });
  if (typeof current !== "string" || !passwordMatches(user.id, current)) {
    count(key, 15);
    return NextResponse.json({ error: "Your current password isn't right." }, { status: 400 });
  }
  clear(key);
  setPassword(user.id, password);
  const s = await createSession(user.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, s.value, cookieOptions(s.maxAge));
  return res;
});
