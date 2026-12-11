/** Starts the background scheduler when the server boots (eBay sale checks, deal scans, stale listings). */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./scheduler");
  }
}
