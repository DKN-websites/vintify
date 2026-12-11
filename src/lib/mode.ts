/**
 * Demo data (placeholder AI output, prices and deals) is only for development and previews.
 * In production a missing key is an error, so paying customers never see made-up numbers.
 * Set VINTIFY_DEMO=1 to force demo mode anywhere (e.g. a public demo site).
 */
export const demoAllowed = () => process.env.NODE_ENV !== "production" || process.env.VINTIFY_DEMO === "1";

export class NotReadyError extends Error {}
export function requireLive(what: string): never {
  throw new NotReadyError(`${what} isn't switched on yet. Please try again later.`);
}
