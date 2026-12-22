import { aiEnabled } from "./ai";
import { stripeConfigured, stripeLive } from "./billing";
import { emailConfigured } from "./email";
import { contactEmail, traderAddress, traderName } from "./site";
import { turnstileSiteKey } from "./turnstile";

export interface LaunchItem { ok: boolean; label: string; todo: string; optional?: boolean }

/** What the owner still has to set up before customers can pay. Shown on the Admin page. */
export function launchItems(): LaunchItem[] {
  return [
    { ok: aiEnabled(), label: "AI key added", todo: "Add ANTHROPIC_API_KEY. This can't see whether there's credit on it, so test one item yourself." },
    { ok: stripeConfigured() && Boolean(process.env.STRIPE_WEBHOOK_SECRET), label: "Stripe connected", todo: "Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET." },
    { ok: stripeLive(), label: "Stripe taking real money", todo: "Swap the test keys for live ones once a test payment has worked." },
    { ok: emailConfigured(), label: "Emails to customers", todo: "Add RESEND_API_KEY and EMAIL_FROM. Password resets, receipts of what was agreed and payment reminders need it." },
    { ok: Boolean(contactEmail()), label: "Contact email on the site", todo: "Add VINTIFY_CONTACT_EMAIL. The terms, privacy and sign-in pages have no address on them without it." },
    { ok: Boolean(traderName() && traderAddress()), label: "Your name and address on the site", todo: "Add VINTIFY_TRADER_NAME and VINTIFY_TRADER_ADDRESS. UK law says paying customers must see who they're buying from. They'll be public, so consider a business address service instead of your home." },
    { ok: Boolean(turnstileSiteKey()), label: "Bot check on the sign-in forms", todo: "Add TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY from Cloudflare. It keeps bots from making accounts. You can take payments without it.", optional: true },
  ];
}

/** Things that must be in place before real money is taken. Test payments work without them. */
export function missingForRealPayments(): string[] {
  if (!stripeLive()) return [];
  return launchItems().filter((i) => !i.ok && !i.optional).map((i) => i.label);
}
