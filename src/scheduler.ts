import { runJobs } from "./lib/jobs";

const g = globalThis as unknown as { __vintifyTimer?: NodeJS.Timeout };
if (process.env.VINTIFY_SCHEDULER !== "off" && !g.__vintifyTimer) {
  const minutes = Number(process.env.VINTIFY_SCAN_MINUTES || 30);
  g.__vintifyTimer = setInterval(() => runJobs().catch((e) => console.error("[vintify] scheduled jobs failed", e)), minutes * 60_000);
  console.log(`[vintify] scheduler on: every ${minutes} min`);
}
