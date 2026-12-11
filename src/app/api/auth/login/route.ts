import { NextResponse } from "next/server";
import { COOKIE, cookieOptions, createSession } from "@/lib/session";
import { findUserByEmail, verifyPassword } from "@/lib/users";
import { failed, limited, succeeded } from "../_limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (limited(req)) return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  const { email, password } = await req.json().catch(() => ({}));
  const user = typeof email === "string" ? findUserByEmail(email) : null;
  if (!user || typeof password !== "string" || !verifyPassword(password, user.password_hash)) {
    failed(req);
    return NextResponse.json({ error: "Wrong email or password." }, { status: 401 });
  }
  succeeded(req);
  const s = await createSession(user.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, s.value, cookieOptions(s.maxAge));
  return res;
}
