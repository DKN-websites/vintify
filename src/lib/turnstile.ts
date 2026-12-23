import crypto from "crypto";

/**
 * Cloudflare Turnstile: the "are you human" check on the sign-in, sign-up and forgotten-password forms.
 * Off until both keys are set. The extension, eBay and Stripe call other addresses, so it never touches them.
 * It must not lock real people out: if Cloudflare can't answer, or our own secret key is wrong, people are let
 * through, and the limits in api/auth/_limit.ts still apply.
 */
const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Reads a Railway variable, forgiving quotes around the value and stray spaces in the value or the name. */
function setting(name: string) {
  const raw = process.env[name] ?? Object.entries(process.env).find(([k]) => k.trim() === name)?.[1] ?? "";
  return raw.trim().replace(/^["']|["']$/g, "").trim();
}
const secret = () => setting("TURNSTILE_SECRET_KEY");
/** The public key for the forms, or "" while the check is off. */
export const turnstileSiteKey = () => (secret() ? setting("TURNSTILE_SITE_KEY") : "");

/**
 * "human": passed, or the check is off. "unavailable": Cloudflare couldn't tell us, so let them through.
 * "missing": the browser sent no answer. "failed": Cloudflare said no.
 */
export type BotCheck = "human" | "unavailable" | "missing" | "failed";

export async function botCheck(token: unknown, ip: string): Promise<BotCheck> {
  if (!turnstileSiteKey()) return "human";
  const answer = typeof token === "string" && token.length <= 2048 ? token : "";
  const body = JSON.stringify({ secret: secret(), response: answer, idempotency_key: crypto.randomUUID(), ...(ip === "local" ? {} : { remoteip: ip }) });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      // Asked even with no answer to check: "missing" only counts against someone if Cloudflare is up.
      const res = await fetch(VERIFY, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(5000) });
      const r = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
      if (r.success) return "human";
      const codes = r["error-codes"] ?? [];
      if (codes.some((c) => c.endsWith("input-secret"))) {
        console.error("[vintify] Turnstile refused TURNSTILE_SECRET_KEY, so the bot check is letting everyone through");
        return "unavailable";
      }
      if (codes.some((c) => c === "missing-input-response" || c === "invalid-input-response" || c === "timeout-or-duplicate")) return answer ? "failed" : "missing";
      console.error("[vintify] Turnstile problem", res.status, codes.join(", "));
    } catch (e) {
      console.error("[vintify] Turnstile unreachable", (e as Error).message);
    }
  }
  return "unavailable";
}

export const NOT_HUMAN = "We couldn't check that you're human. If there's a box to tick, tick it and try again. If there isn't, refresh the page or switch off your ad blocker.";
