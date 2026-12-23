import { contactEmail, traderAddress, traderName } from "@/lib/site";
import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Privacy" };
export const dynamic = "force-dynamic"; // shows the details set in Railway

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="23 December 2026">
      <p>This policy explains what Vintify collects, why, and your rights under UK data protection law (UK GDPR). {traderName() ? <>Vintify is run by {traderName()}{traderAddress() && <>, {traderAddress()}</>}, who is responsible for your data.</> : "The owner of vintify.uk is responsible for your data."}</p>
      <h2>What we collect</h2>
      <ul>
        <li><b>Account:</b> your email address and a securely hashed password.</li>
        <li><b>Your items:</b> photos you upload, item details, prices and listings, and which marketplaces you list on. We remove hidden details, such as where a photo was taken, from photos you add.</li>
        <li><b>Profit tracker:</b> what you tell us you paid, sold things for and spent on fees and postage.</li>
        <li><b>Fakeometer reports:</b> small copies of the photos you check, the listing&apos;s text and link, and the result, so you can open the report again.</li>
        <li><b>Searches and deals:</b> the searches you make or save, and the deals found for you.</li>
        <li><b>Security:</b> your internet address, held briefly to stop people guessing passwords and bots making accounts.</li>
        <li><b>Connections:</b> if you connect eBay, an access token that lets Vintify post and check sales for you. You can disconnect at any time.</li>
        <li><b>Your own Vinted or Depop page:</b> if you add it with the browser extension, the titles, prices, photo links and links of your listings on it.</li>
        <li><b>Alerts:</b> if you switch on phone or browser alerts, the address your browser gives us to send them to. You can switch them off at any time.</li>
        <li><b>Billing:</b> your plan and subscription status. Stripe processes your payment details. We don&apos;t see your full card number.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to run Vintify for you: identifying and pricing items, preparing listings, finding deals and alerting you to sales. Photos and item details are sent to our AI provider (Anthropic) to identify items and write listings, and searches are sent to eBay&apos;s official API for prices. We don&apos;t sell your data or use it for advertising.</p>
      <p>Our legal reasons are that we need this data to give you the service you signed up for, that we have a legitimate interest in keeping Vintify secure, and, for alerts, that you agreed to them.</p>
      <p>Photos in a listing are at long, unguessable web addresses that anyone with the address can open, because eBay has to fetch them. Your original photos and Fakeometer reports can only be opened from your account.</p>
      <h2>Who we share it with</h2>
      <ul>
        <li>Anthropic (AI processing), eBay (when you connect your account), Stripe (payments), our hosting provider (Railway), and, if you switch on alerts, your browser&apos;s own alert service (Google, Apple, Mozilla or Microsoft), which receives them encrypted. Our email service (Resend) receives your email address and the emails we send you. Cloudflare carries traffic to and from the site, and checks that the people using our sign-in, sign-up and password forms aren&apos;t bots. For that it looks at technical details such as your internet address and browser.</li>
      </ul>
      <p>Some of these companies handle data outside the UK, including in the United States. Where they do, the transfer relies on the safeguards UK law allows, such as approved contract terms.</p>
      <h2>How long we keep it</h2>
      <p>For as long as your account is open. When you close your account we delete your items, photos and connections, apart from billing records we must keep by law.</p>
      <h2>Your rights</h2>
      <p>You can ask for a copy of your data, ask us to correct or delete it, or object to how we use it. {contactEmail() && <>Contact {contactEmail()}.</>} You can also complain to the Information Commissioner&apos;s Office (ico.org.uk).</p>
      <h2>Cookies</h2>
      <p>We use one essential cookie to keep you signed in. No tracking or advertising cookies.</p>
    </LegalPage>
  );
}
