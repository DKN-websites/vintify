/**
 * Demo data (placeholder AI output, prices and deals) is only for development and previews.
 * In production a missing key is an error, so paying customers never see made-up numbers.
 * Set VINTIFY_DEMO=1 to force demo mode anywhere (e.g. a public demo site).
 */
export const demoAllowed = () => process.env.NODE_ENV !== "production" || process.env.VINTIFY_DEMO === "1";

export class NotReadyError extends Error {}
/** The AI service can't answer: out of credit, a bad key, overloaded or unreachable. */
export class AiUnavailableError extends NotReadyError {
  constructor() { super("AI is unavailable right now. This didn't use any of your allowance. Please try again later."); }
}
export function requireLive(what: string): never {
  throw new NotReadyError(`${what} isn't switched on yet. You can still fill things in by hand.`);
}
