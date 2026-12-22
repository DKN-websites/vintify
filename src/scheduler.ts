import { runAllJobs } from "./lib/jobs";

// Every tick: eBay sale sync and stale checks for every user. Deal scans run per plan
// (every 30 minutes on Pro, never on Free), so the tick just needs to be at least that often.
const g = globalThis as unknown as { __vintifyTimer?: NodeJS.Timeout };
if (process.env.VINTIFY_SCHEDULER !== "off" && !g.__vintifyTimer) {
  const minutes = Number(process.env.VINTIFY_SCAN_MINUTES || 15);
  g.__vintifyTimer = setInterval(() => runAllJobs().catch((e) => console.error("[vintify] scheduled jobs failed", e)), minutes * 60_000);
  console.log(`[vintify] scheduler on: every ${minutes} min`);
}
