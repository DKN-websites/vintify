import { FREE, PRO, gbp } from "@/lib/plans";
import { contactEmail, traderAddress, traderName } from "@/lib/site";
import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Terms" };
export const dynamic = "force-dynamic"; // shows the details set in Railway

export default function Terms() {
  return (
    <LegalPage title="Terms of service" updated="22 December 2026">
      <p>These terms cover your use of Vintify, a tool that helps you price, photograph, list and track clothing you sell on other marketplaces. By creating an account you agree to them.</p>
      <h2>Who we are</h2>
      <p>Vintify is run by {traderName() || "the owner of vintify.uk"}{traderAddress() && <>, {traderAddress()}</>}.{contactEmail() && <> Email: <a className="underline" href={`mailto:${contactEmail()}`}>{contactEmail()}</a>.</>}</p>
      <h2>Your plan</h2>
      <ul>
        <li>The Free plan costs nothing and includes {FREE.searches} searches a week. Pro is a monthly subscription ({gbp(PRO.pricePence)} a month) and includes {PRO.items} new items and {PRO.checks} Fakeometer checks a week. Weekly limits start again on Monday, and what you don&apos;t use doesn&apos;t carry over.</li>
        <li>If you subscribed to Base or Pro before the Free plan began, you keep the price and limits you signed up for until you cancel or change plan.</li>
        <li>On a paid plan, you&apos;re charged at the start of each billing month until you cancel. You can cancel at any time from the billing page, and you keep access until the end of the month you&apos;ve paid for. There&apos;s no minimum term. After that you move to the Free plan.</li>
        <li>You also have 14 days from the day you subscribe to change your mind and get your money back. When you subscribe you ask us to start straight away, so we keep a share of the price for the days you had. Use the billing page or email us, and we&apos;ll refund the card you paid with within 14 days.</li>
        <li>We&apos;ll email you a reminder about every six months, a week before a payment, and tell you before any price change so you can cancel first.</li>
        <li>If a payment fails, we&apos;ll email you and try the card again over the next few days. If it still doesn&apos;t work, you move to the Free plan.</li>
        <li>Upgrading takes effect straight away, and the difference is charged or credited pro rata.</li>
        <li>Payments are processed by Stripe. We never see or store your full card details.</li>
      </ul>
      <h2>Using Vintify</h2>
      <ul>
        <li>You&apos;re responsible for your listings: check every price, description and photo before you post it, and make sure what you sell is genuine and described honestly.</li>
        <li>Prices and resale estimates are suggestions based on available data, not guarantees.</li>
        <li>The Fakeometer is an opinion made by AI from photos. It can be wrong both ways, and it isn&apos;t proof that an item is real or fake.</li>
        <li>Vinted and Depop don&apos;t allow automated tools. The browser extension reads their pages when you ask it to, and its auto-search and Watch my pages open pages by themselves if you switch them on. Either site could limit or close your account for this, so whether to use them is your choice.</li>
        <li>You must follow the rules of each marketplace you sell on. Vintify is not affiliated with Vinted, eBay or Depop.</li>
        <li>Don&apos;t misuse the service, for example by trying to access other people&apos;s accounts, overloading it, or reselling access.</li>
      </ul>
      <h2>Your content</h2>
      <p>Your photos, items and listings stay yours. You give us permission to store and process them only to run the service for you. You can delete items at any time.</p>
      <h2>Availability and liability</h2>
      <p>We work to keep Vintify running smoothly but can&apos;t promise it will always be available or error-free, or that a marketplace won&apos;t change how it works. To the extent the law allows, our liability is limited to the fees you paid in the last three months. Nothing in these terms limits your statutory rights as a consumer.</p>
      <h2>Changes and contact</h2>
      <p>We may update these terms, and we&apos;ll tell you about important changes by email or in the app.{contactEmail() && <> Questions: contact {contactEmail()}.</>}</p>
    </LegalPage>
  );
}
