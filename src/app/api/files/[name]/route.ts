import fs from "fs";
import path from "path";
import { userFromRequest } from "@/lib/auth";
import { db, UPLOAD_DIR } from "@/lib/db";

export const runtime = "nodejs";
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif", ".heic": "image/heic", ".heif": "image/heif" };

/**
 * Listing photos (_enh) are open to anyone with the address, because eBay and the extension fetch them without
 * signing in. Everything else (the original photos and Fakeometer reports) is only for the account it belongs to.
 */
async function allowed(req: Request, name: string) {
  if (/_enh\.jpg$/.test(name)) return true;
  const user = await userFromRequest(req);
  if (!user) return false;
  const check = name.match(/^chk_(.{10})_\d+_/);
  return !!(check
    ? db.prepare("SELECT 1 FROM checks WHERE id = ? AND user_id = ?").get(check[1], user.id)
    : db.prepare("SELECT 1 FROM photos p JOIN items i ON i.id = p.item_id WHERE p.original_file = ? AND i.user_id = ?").get(name, user.id));
}

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = path.basename((await params).name);
  const file = path.join(UPLOAD_DIR, name);
  if (!(await allowed(req, name)) || !fs.existsSync(file)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(fs.readFileSync(file), {
    headers: {
      "Content-Type": TYPES[path.extname(name).toLowerCase()] ?? "application/octet-stream",
      // "private" keeps copies out of Cloudflare, so a deleted photo is really gone.
      "Cache-Control": "private, max-age=86400",
    },
  });
}
