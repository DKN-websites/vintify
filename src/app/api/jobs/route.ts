import { NextResponse } from "next/server";
import { runAllJobs } from "@/lib/jobs";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Runs background jobs for every subscriber. The built-in scheduler already does this; on a
 * serverless host, point a cron at POST /api/jobs with "Authorization: Bearer $CRON_SECRET".
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await runAllJobs());
}
