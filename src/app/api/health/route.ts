import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { EXTENSION_VERSION } from "@/lib/extension-version";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  db.prepare("SELECT 1").get();
  return NextResponse.json({ ok: true, extension: EXTENSION_VERSION });
}
