/** Starts the background scheduler when the server boots (deal scans + stale listing checks). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VINTIFY_SCHEDULER === "off") return;
  const minutes = Number(process.env.VINTIFY_SCAN_MINUTES || 30);
  const { runJobs } = await import("./lib/jobs");
  const g = globalThis as unknown as { __vintifyTimer?: NodeJS.Timeout };
  if (g.__vintifyTimer) return;
  g.__vintifyTimer = setInterval(() => runJobs().catch((e) => console.error("[vintify] scheduled jobs failed", e)), minutes * 60_000);
  console.log(`[vintify] scheduler on: deal scans every ${minutes} min`);
}
