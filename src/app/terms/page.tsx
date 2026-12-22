import { FREE, PRO, gbp } from "@/lib/plans";
import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Terms" };
const CONTACT = process.env.VINTIFY_CONTACT_EMAIL || "the email address on our website";

export default function Terms() {
  return (
    <LegalPage title="Terms of service" updated="22 December 2026">
      <p>These terms cover your use of Vintify, a tool that helps you price, photograph, list and track clothing you sell on other marketplaces. By creating an account you agree to them.</p>
      <h2>Your plan</h2>
      <ul>
        <li>The Free plan costs nothing and includes {FREE.searches} searches a week. Pro is a monthly subscription ({gbp(PRO.pricePence)} a month) and includes {PRO.items} new items and {PRO.checks} Fakeometer checks a week. Weekly limits start again on Monday, and what you don&apos;t use doesn&apos;t carry over.</li>
        <li>If you subscribed to Base or Pro before the Free plan began, you keep the price and limits you signed up for until you cancel or change plan.</li>
        <li>On a paid plan, you&apos;re charged at the start of each billing month until you cancel. You can cancel at any time from the billing page, and you keep access until the end of the month you&apos;ve paid for. After that you move to the Free plan.</li>
        <li>Upgrading takes effect straight away, and the difference is charged or credited pro rata.</li>
        <li>Payments are processed by Stripe. We never see or store your full card details.</li>
      </ul>
      <h2>Using Vintify</h2>
      <ul>
        <li>You&apos;re responsible for your listings: check every price, description and photo before you post it, and make sure what you sell is genuine and described honestly.</li>
        <li>Prices and resale estimates are suggestions based on available data, not guarantees.</li>
        <li>You must follow the rules of each marketplace you sell on. Vintify is not affiliated with Vinted, eBay or Depop.</li>
        <li>Don&apos;t misuse the service, for example by trying to access other people&apos;s accounts, overloading it, or reselling access.</li>
      </ul>
      <h2>Your content</h2>
      <p>Your photos, items and listings stay yours. You give us permission to store and process them only to run the service for you. You can delete items at any time.</p>
      <h2>Availability and liability</h2>
      <p>We work to keep Vintify running smoothly but can&apos;t promise it will always be available or error-free, or that a marketplace won&apos;t change how it works. To the extent the law allows, our liability is limited to the fees you paid in the last three months. Nothing in these terms limits your statutory rights as a consumer.</p>
      <h2>Changes and contact</h2>
      <p>We may update these terms, and we&apos;ll tell you about important changes by email or in the app. Questions: contact {CONTACT}.</p>
    </LegalPage>
  );
}
