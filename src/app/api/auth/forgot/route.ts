import { NextResponse } from "next/server";
import { emailConfigured, sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/site";
import { findUserByEmail, newResetToken, RESET_MINUTES } from "@/lib/users";
import { botCheck, NOT_HUMAN } from "@/lib/turnstile";
import { count, ipOf, over, TOO_MANY } from "../_limit";

export const runtime = "nodejs";

/** Emails a reset link. The answer is the same whether or not the account exists, so it can't be used to look people up. */
export async function POST(req: Request) {
  if (!emailConfigured()) return NextResponse.json({ error: "Password emails aren't switched on yet." }, { status: 503 });
  const { email, botToken } = await req.json().catch(() => ({}));
  if (typeof email !== "string" || !email.includes("@") || email.length > 200) return NextResponse.json({ error: "Enter your email address." }, { status: 400 });
  const byIp = `forgot:${ipOf(req)}`, byEmail = `forgot:${email.trim().toLowerCase()}`;
  if (over(byIp, 10)) return NextResponse.json({ error: TOO_MANY }, { status: 429 });
  count(byIp, 60);
  const check = await botCheck(botToken, ipOf(req));
  if (check === "missing" || check === "failed") return NextResponse.json({ error: NOT_HUMAN }, { status: 400 });
  const user = findUserByEmail(email);
  if (user && !over(byEmail, 3)) {
    count(byEmail, 60);
    // Not waited for, so how long this takes doesn't give away that the account exists.
    void sendEmail({
      to: user.email, subject: "Reset your Vintify password",
      text: `Choose a new password here:\n${siteUrl()}/reset?token=${newResetToken(user.id)}\n\nThe link works once, for ${RESET_MINUTES} minutes. If you didn't ask for this, ignore this email and your password stays the same.\n\nVintify`,
    }).catch((e) => console.error("[vintify] reset email failed", (e as Error).message));
  }
  return NextResponse.json({ ok: true });
}
