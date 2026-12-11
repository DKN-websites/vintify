import { NextResponse } from "next/server";
import { runJobs } from "@/lib/jobs";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Runs deal scans and stale-listing checks. The built-in scheduler calls these every 30 min;
 * when hosting on a serverless platform, point a cron at POST /api/jobs instead
 * (protect it with CRON_SECRET).
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await runJobs());
}
