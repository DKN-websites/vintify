import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { pageUser } from "@/lib/auth";
import { CONDITIONS } from "@/lib/conditions";
import { ROYAL_MAIL_PRICES, SIMPLE_DELIVERY_PRICES, postageGuide } from "@/lib/postage";

export const metadata = { title: "How to sell" };

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a className="font-medium text-brand-700 underline" href={href} target="_blank" rel="noreferrer">{children}</a>;
const In = ({ href, children }: { href: string; children: React.ReactNode }) => <Link className="font-medium text-brand-700 underline" href={href}>{children}</Link>;

const WORDS: [string, string][] = [
  ["Listing", "The page a buyer sees for your item, with its photos, title, description and price."],
  ["Resells for", "Our estimate of what you could sell the item for. It comes from similar items on eBay, so treat it as a guide."],
  ["Profit", "What's left after what you paid, postage and Vinted or Depop's costs. eBay takes more from business sellers, so expect less there."],
  ["Deal score", "Out of 100. The higher it is, the better the profit compared with the price."],
  ["Fakeometer", "Looks at photos for signs that an item is fake. It's an opinion, not proof."],
  ["Take it down", "Remove a listing because the item sold somewhere else, so two people don't buy it."],
  ["Browser extension", "A small add-on for Chrome on a computer. It fills in Vinted and Depop's sell forms, and you press Post."],
];

export default async function Guide() {
  const { plan } = await pageUser();
  const postage = postageGuide();
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="How to sell your first item" subtitle="Everything from taking photos to getting paid, in plain words." />

      <section className="card p-5 sm:p-6">
        <ol className="space-y-6">
          {([
            ["Take photos", <>Use daylight and a plain background. Take the front, the back, the brand label, the size label and any marks. Then go to <In href="/new">Add item</In>.{!plan.items && <> Adding items is part of <In href="/billing">Pro</In>. On Free you can search for things to sell, save the good ones and track your profit.</>}</>],
            ["Check what Vintify wrote", <>It fills in the details, suggests a price and writes a listing for each site. Correct anything that&apos;s wrong, above all the brand, size and condition.</>],
            ["Put it up for sale", <>Open the item, choose Vinted, eBay or Depop, and follow the steps on that tab. For most first sales, Vinted is the simplest: sellers pay no fee, the buyer pays the postage and you get a label.</>],
            ["Tell Vintify it's up", <>Press <b>It&apos;s up for sale</b> on the item. That&apos;s how Vintify knows what to remind you about.</>],
            ["When it sells, post it", <>Put it in a clean bag or box and stick on the label from the site, or show the code at the drop-off point. Keep the receipt until the buyer has it.</>],
            ["Take it down everywhere else", <>Press <b>It sold here</b>. Vintify lists the other places to remove it from under <In href="/selling">Selling</In>. Add what you paid, and <In href="/profit">Profit</In> shows what you really made.</>],
          ] as [string, React.ReactNode][]).map(([t, body], i) => (
            <li key={t} className="flex gap-4">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-field text-sm font-semibold text-white">{i + 1}</span>
              <div className="min-w-0"><h2 className="font-semibold text-ink">{t}</h2><p className="mt-1 text-sm leading-relaxed text-zinc-700">{body}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section id="account" className="card scroll-mt-24 space-y-3 p-5 text-sm leading-relaxed text-zinc-700 sm:p-6">
        <h2 className="text-base font-semibold text-ink">Do you need a business account?</h2>
        <p><b className="text-ink">Selling your own old clothes?</b> A normal, private account is fine on every site.</p>
        <p><b className="text-ink">Buying things to sell for a profit?</b> The sites treat that as a business, even if it&apos;s small:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li><b>eBay</b> says you must register as a business if you buy items to resell. <Out href="https://www.ebay.co.uk/help/policies/selling-policies/business-seller-policy?id=4710">eBay&apos;s rule</Out></li>
          <li><b>Vinted</b> says normal accounts can&apos;t be used to sell professionally, and asks you to sign up as a Pro seller. It doesn&apos;t allow new items bought just to resell. <Out href="https://www.vinted.co.uk/help/4/1120">Vinted&apos;s rule</Out></li>
        </ul>
        <p>Selling as a business also gives online buyers at least 14 days to change their mind. <Out href="https://www.gov.uk/accepting-returns-and-giving-refunds/distance-selling">GOV.UK on returns</Out></p>
        <p><b className="text-ink">Tax:</b> if you take more than £1,000 in a tax year from trading, before taking off your costs, you need to tell HMRC. Selling your own used things usually doesn&apos;t count. <Out href="https://www.gov.uk/guidance/check-if-you-need-to-tell-hmrc-about-your-income-from-online-platforms">Check on GOV.UK</Out></p>
      </section>

      <section id="postage" className="card scroll-mt-24 space-y-3 p-5 text-sm leading-relaxed text-zinc-700 sm:p-6">
        <h2 className="text-base font-semibold text-ink">Postage, payment and returns</h2>
        <dl className="space-y-3">
          <div><dt className="font-medium text-ink">Vinted</dt><dd>You choose a parcel size. The buyer pays for postage and you get a label.</dd></div>
          <div><dt className="font-medium text-ink">Depop</dt><dd>Use Depop&apos;s own label, or choose Other and set your own postage price.</dd></div>
          <div><dt className="font-medium text-ink">eBay, private account</dt><dd>eBay arranges postage for most items and sets the price from the size and weight. The buyer pays unless you offer it free. eBay calls this Simple Delivery. <Out href={SIMPLE_DELIVERY_PRICES}>eBay&apos;s postage prices</Out></dd></div>
          <div><dt className="font-medium text-ink">eBay, business account</dt><dd>eBay asks you for three things, which it calls policies: what buyers pay for <b>postage</b>, how they <b>pay</b> you, and how long they have for <b>returns</b>. You set them once in <In href="/settings#ebay">Settings</In> and Vintify uses them for each listing.</dd></div>
        </dl>
        <div className="rounded-xl bg-zinc-50 p-3">
          <p className="font-medium text-ink">Royal Mail 2nd Class, if you buy your own postage</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">{postage.sizes.map((s) => <li key={s.label}><b>{s.label}{s.price && `, ${s.price}`}:</b> {s.fits}.</li>)}</ul>
          <p className="mt-1.5">{postage.checked && `Checked on ${postage.checked}. `}<Out href={ROYAL_MAIL_PRICES}>See today&apos;s prices</Out></p>
        </div>
      </section>

      <section className="card grid gap-x-10 gap-y-6 p-5 text-sm sm:p-6 md:grid-cols-2">
        <div><h2 className="text-base font-semibold text-ink">Which condition is it?</h2><dl className="mt-3 space-y-2.5">{CONDITIONS.map((c) => <div key={c.id}><dt className="font-medium text-ink">{c.label}</dt><dd className="text-zinc-600">{c.help}</dd></div>)}</dl></div>
        <div><h2 className="text-base font-semibold text-ink">Words we use</h2><dl className="mt-3 space-y-2.5">{WORDS.map(([w, m]) => <div key={w}><dt className="font-medium text-ink">{w}</dt><dd className="text-zinc-600">{m}</dd></div>)}</dl></div>
      </section>
    </div>
  );
}
