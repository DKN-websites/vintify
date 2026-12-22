import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { db, UPLOAD_DIR } from "@/lib/db";
import { cancelEverything } from "@/lib/billing";
import { COOKIE } from "@/lib/session";

export const runtime = "nodejs";

/** Closes the account: cancels any subscription, deletes photos, items, deals and settings. */
export const DELETE = withUser(async (_req, _ctx, user) => {
  if (user.is_admin) return NextResponse.json({ error: "The owner account can't be deleted from here." }, { status: 400 });
  try {
    await cancelEverything(user);
  } catch (e) {
    console.error("[vintify] cancel failed", e);
    return NextResponse.json({ error: "We couldn't cancel your payments, so your account hasn't been deleted. Please try again in a few minutes." }, { status: 502 });
  }
  const files = db.prepare("SELECT p.original_file, p.enhanced_file FROM photos p JOIN items i ON i.id = p.item_id WHERE i.user_id = ?").all(user.id) as { original_file: string; enhanced_file: string | null }[];
  for (const f of files) for (const n of [f.original_file, f.enhanced_file]) if (n) fs.rmSync(path.join(UPLOAD_DIR, n), { force: true });
  const checks = db.prepare("SELECT photos FROM checks WHERE user_id = ?").all(user.id) as { photos: string }[];
  for (const c of checks) for (const n of JSON.parse(c.photos) as string[]) fs.rmSync(path.join(UPLOAD_DIR, n), { force: true });
  db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { maxAge: 0, path: "/" });
  return res;
});
