import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { Garment, type GarmentKind } from "@/components/Garments";
import { HeroRail } from "@/components/HeroRail";
import { ListingExample } from "@/components/ListingExample";
import { Logo } from "@/components/Logo";
import { PlanCards } from "@/components/PlanCards";
import { ThemeToggle } from "@/components/ThemeToggle";
import { optionalUser } from "@/lib/auth";
import { FREE, PRO, gbp } from "@/lib/plans";
import { proOpen } from "@/lib/pro-sales";
import { contactEmail, traderAddress, traderName } from "@/lib/site";

const NAV = [["#how", "How it works"], ["#deals", "Deal finder"], ["#pricing", "Pricing"], ["#faq", "Questions"]];

const DEALS: { title: string; kind: GarmentKind; price: string; profit: string; why: string; detail: string }[] = [
  { title: "Ralph Loren cable knit jumper L", kind: "jumper", price: "£9.99", profit: "£31", why: "Misspelt brand", detail: "Most buyers never see it" },
  { title: "Carhartt Detroit jacket", kind: "jacket", price: "£28.00", profit: "£54", why: "Just listed", detail: "Be first to it" },
  { title: "mens jeans good con", kind: "jeans", price: "£6.50", profit: "£17", why: "Weak listing", detail: "Vague title, ready to relist properly" },
];

const FAQ = [
  ["How much does it cost?", `Searching is free, ${FREE.searches} times a week, and so is the profit tracker. Pro is ${gbp(PRO.pricePence)} a month and lets you list ${PRO.items} items and run ${PRO.checks} Fakeometer checks a week, with unlimited searches. You can cancel any time from your billing page.`],
  ["Does Vintify post to Vinted and Depop for me?", "No. They don't let other apps post for you, so our free Chrome extension fills in their sell forms and you press Post yourself. On a phone, you copy the words across. Vintify can post to eBay for you if you have an eBay business account."],
  ["Where do prices come from?", "From similar items for sale on eBay. We ignore the ones that are far too high or low, then take a bit off, because things usually sell for less than people ask. Buttons let you compare with Vinted and Depop yourself."],
  ["Could using Vintify get my Vinted account blocked?", "The deal finder only searches eBay by itself, which eBay allows. Vinted and Depop don't allow automated tools, and the browser extension reads their pages when you ask it to. Auto-search and Watch my pages open pages by themselves, so they carry the most risk and stay off unless you switch them on. Either site could limit or block an account for this, so it's your choice. We're not connected to Vinted or Depop."],
  ["Do I need a business account?", "Not to sell your own old clothes. If you buy things to resell, eBay says you must have a business account and Vinted asks you to use a Pro seller account. Vintify's guide explains what that means."],
  ["Will enhanced photos misrepresent my items?", "No. Colour corrections are capped and nothing on the garment is edited, so stains, pilling and fading stay visible. Buyers get what they see."],
];

/** What the page promises, which depends on whether new customers can buy Pro. The free plan can't list items. */
const PITCH = {
  pro: { title: "Vintify · List smarter on Vinted, eBay and Depop", description: "Turn a few photos into a priced, polished listing for Vinted, eBay and Depop, and find clothes worth reselling." },
  free: { title: "Vintify · Find clothes worth reselling", description: "Search eBay for clothes worth reselling, see the likely profit before you buy, and track what you really made. Free to start." },
};

export function generateMetadata(): Metadata {
  const { title, description } = proOpen() ? PITCH.pro : PITCH.free;
  return { title: { absolute: title }, description, openGraph: { title, description, url: "/", siteName: "Vintify", type: "website", locale: "en_GB" }, alternates: { canonical: "/" } };
}

export default async function Landing() {
  const user = await optionalUser();
  const open = proOpen();
  const start = user ? (open ? "/new" : "/dashboard") : "/signup";
  return (
    <div className="overflow-x-clip bg-surface">
      <div className="bg-field text-white">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Logo dark />
          <nav className="hidden gap-8 text-[0.95rem] font-medium md:flex" aria-label="Main">
            {NAV.map(([href, label]) => <a key={href} href={href} className="underline-offset-8 hover:underline">{label}</a>)}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle className="border-white/30! bg-transparent! text-white! hover:bg-white/10!" />
            {user
              ? <Link href="/dashboard" className="btn bg-white/15 text-white hover:bg-white/25 focus-visible:outline-white">Open app</Link>
              : <Link href="/login" className="btn bg-white/15 text-white hover:bg-white/25 focus-visible:outline-white">Sign in</Link>}
          </div>
        </header>

        <section className="pt-6 sm:pt-10">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h1 className="font-display text-[2.9rem] leading-[0.95] font-extrabold tracking-[-0.03em] sm:text-7xl lg:text-[5.5rem]">{open ? <><span className="whitespace-nowrap">Snap it.</span> <span className="whitespace-nowrap">Price it.</span> <span className="sm:whitespace-nowrap">List it everywhere.</span></>
              : <><span className="whitespace-nowrap">Find it.</span> <span className="whitespace-nowrap">Flip it.</span> <span className="sm:whitespace-nowrap">Know what you made.</span></>}</h1>
            <div className="mt-5 flex flex-col gap-x-14 gap-y-5 sm:mt-7 lg:flex-row lg:items-center lg:justify-between">
              <p className="max-w-[58ch] text-[1.05rem] leading-relaxed sm:text-lg">{open ? "Vintify turns a few photos into a priced, polished listing for Vinted, eBay and Depop. When it sells on one, it tells you to take the others down."
                : "Vintify searches eBay for clothes worth reselling and shows the likely profit before you buy. Then it keeps track of what you paid, what it sold for and what you really made."}</p>
              <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3">
                <Link href={start} className="btn-ticket h-12 px-6 text-base">{user ? (open ? "List an item" : "Open Vintify") : "Start free"} <ArrowRight className="h-4 w-4" /></Link>
                {open ? <a href="#pricing" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">Pro is {gbp(PRO.pricePence)} a month</a>
                  : <span className="text-sm">No card needed. Searching works on a computer,<br className="hidden sm:block" /> and the profit tracker works on your phone too.</span>}
              </div>
            </div>
          </div>
          <div className="mt-9 pb-7 sm:mt-12"><HeroRail tracker={!open} /></div>
        </section>
      </div>

      <main>
        {open ? <><How /><Deals /></> : <><Deals free /><Tracker /><How paused /></>}

        <section className="mx-auto grid max-w-6xl gap-x-14 gap-y-5 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-2">
          <h2 className="font-display text-3xl leading-[1.05] font-extrabold tracking-[-0.02em] text-balance text-ink sm:text-5xl">You stay in control of every post</h2>
          <div className="max-w-[62ch] space-y-4 text-lg leading-relaxed text-zinc-700">
            <p>Vintify connects to eBay the official way, and its servers never read Vinted or Depop.</p>
            <p>The browser extension never posts for you. Vinted and Depop don&apos;t allow automated tools, so reading their pages with it carries some risk to your account. The parts that run by themselves are off until you switch them on.</p>
          </div>
        </section>

        <section id="pricing" className="scroll-mt-0 bg-brand-50">
          <div className="mx-auto max-w-5xl px-4 py-20 sm:px-6 sm:py-28">
            <h2 className="font-display text-4xl leading-[1.02] font-extrabold tracking-[-0.02em] text-ink sm:text-6xl">Simple pricing</h2>
            <p className="mt-4 max-w-[52ch] text-lg text-zinc-700">Find deals and track your profit for free. Get Pro when you want to list items and check for fakes. Cancel any time.</p>
            <div className="mt-10">
              {!open && <p role="status" className="mb-5 rounded-xl bg-amber-50 px-4 py-3 text-amber-800">AI is unavailable right now, so new Pro sign-ups are paused. You can still search and track your profit on the Free plan.</p>}
              <PlanCards action={(id) => (
                id === "pro"
                  ? !open ? <span className="btn h-12 w-full bg-white/15 text-base text-white">Paused for now</span>
                  : <Link href={user ? "/billing?plan=pro" : "/signup?plan=pro"} className="btn-ticket h-12 w-full text-base">Get Pro</Link>
                  : <Link href={user ? "/search" : "/signup"} className="btn-dark h-12 w-full text-base">Start free</Link>
              )} />
            </div>
            <p className="mt-5 text-sm text-zinc-700">The free plan needs no card. Payments are handled securely by Stripe.</p>
          </div>
        </section>

        <section id="faq" className="mx-auto grid max-w-6xl scroll-mt-0 gap-x-14 gap-y-8 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1fr_1.8fr]">
          <h2 className="font-display text-4xl leading-[1.02] font-extrabold tracking-[-0.02em] text-ink sm:text-5xl">Questions</h2>
          <div className="divide-y divide-zinc-200 border-y border-zinc-200">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-medium text-ink [&::-webkit-details-marker]:hidden">{q}<Plus className="h-5 w-5 shrink-0 text-brand-700 transition-transform duration-200 group-open:rotate-45" /></summary>
                <p className="max-w-[65ch] pb-6 leading-relaxed text-zinc-700">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <section className="bg-field text-white">
        <div className="h-2.5 bg-[linear-gradient(#f4f7f8,#aab6bb_55%,#78868c)]" aria-hidden="true" />
        <div className="mx-auto grid max-w-6xl items-start gap-x-14 px-4 sm:px-6 md:grid-cols-[1.4fr_1fr]">
          <div className="py-16 sm:py-24">
            <h2 className="font-display text-4xl leading-[1] font-extrabold tracking-[-0.02em] text-balance sm:text-6xl">{open ? "Your next listing takes a minute" : "Find your next flip"}</h2>
            <p className="mt-5 max-w-[48ch] text-lg leading-relaxed">{open ? "Upload a few photos and see the price, the photos and the listings for every platform." : "Make a free account, search for a brand you know and see what's worth buying."}</p>
            <Link href={start} className="btn-ticket mt-8 h-12 px-6 text-base">{user ? (open ? "Start listing" : "Open Vintify") : "Get started"} <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <Garment kind="rugby" className="hidden w-80 justify-self-center md:block" />
        </div>
      </section>

      <footer className="bg-field-deep text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-8 text-sm sm:px-6">
          <Logo dark />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <Link href="/terms" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Terms</Link>
            <Link href="/privacy" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Privacy</Link>
            {contactEmail() && <a href={`mailto:${contactEmail()}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Contact</a>}
            <span>Vintify is not affiliated with Vinted, eBay or Depop.</span>
          </div>
          {traderName() && <p className="w-full text-white/80">Vintify is run by {[traderName(), traderAddress()].filter(Boolean).join(", ")}.</p>}
        </div>
      </footer>
    </div>
  );
}

function Step({ n, title, body, children }: { n: number; title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-[60ch]">
      <h3 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-ink sm:text-4xl">{n}. {title}</h3>
      <p className="mt-3 text-lg leading-relaxed text-zinc-800">{body}</p>
      {children}
    </div>
  );
}

/** Similar listings on a price line, with the one silly price crossed out and the three prices Vintify suggests. */
function PriceLine() {
  // £25 to £55 fills the solid part of the line. The odd one out sits past the dashes.
  const at = (p: number) => `${((p - 25) / 30) * 80}%`;
  const seen = [26, 30, 31, 34, 35, 37, 38, 39, 41, 43, 46, 49];
  return (
    <figure className="mt-10">
      <div className="relative h-54" role="img" aria-label="Example: similar fleeces mostly sell between £26 and £49. Vintify ignores one at £75, and suggests £38, or £32 for a quick sale and £45 at most.">
        <div className="absolute top-28 left-0 h-0.5 w-[80%] bg-zinc-300" />
        <div className="absolute top-28 right-0 w-[20%] border-t-2 border-dashed border-zinc-300" />
        <div className="absolute top-28 h-3 -translate-y-1/2 rounded-full bg-brand-600" style={{ left: at(32), width: `${(13 / 30) * 80}%` }} />
        {seen.map((p) => <span key={p} className="absolute top-36 h-3 w-3 -translate-x-1/2 rounded-full bg-zinc-400" style={{ left: at(p) }} />)}
        <span className="absolute top-34 -translate-x-1/2 text-center text-sm text-zinc-600" style={{ left: "92%" }}><span className="block font-semibold line-through">£75</span>Ignored</span>
        <span className="absolute top-42 text-sm text-zinc-600" style={{ left: at(26) }}>Similar listings</span>
        <span className="absolute top-12 -translate-x-full pr-1 text-right text-ink" style={{ left: at(33) }}><span className="block text-sm text-zinc-600">Quick</span><span className="font-display text-2xl font-extrabold">£32</span></span>
        <span className="absolute top-0 -translate-x-1/2 rounded-xl bg-ticket px-4 pt-1.5 pb-2 text-center text-ticket-ink sm:px-5" style={{ left: at(38.5) }}><span className="block text-sm font-medium">Suggested</span><span className="block font-display text-4xl leading-none font-extrabold sm:text-5xl">£38</span></span>
        <span className="absolute top-12 pl-1 text-ink" style={{ left: at(44.5) }}><span className="block text-sm text-zinc-600">Max</span><span className="font-display text-2xl font-extrabold">£45</span></span>
      </div>
      <figcaption className="text-sm text-zinc-600">Example prices for the fleece above.</figcaption>
    </figure>
  );
}

function How({ paused = false }: { paused?: boolean }) {
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-6 px-4 pt-20 pb-24 sm:px-6 sm:pt-28 sm:pb-32">
      <h2 className="max-w-[18ch] font-display text-4xl leading-[1.02] font-extrabold tracking-[-0.02em] text-balance text-ink sm:text-6xl">From photo to listed in three steps</h2>
      {paused && <p className="mt-5 max-w-[60ch] rounded-xl bg-amber-50 px-4 py-3 text-amber-800">This is what Pro does. New Pro sign-ups are paused for now, so you can&apos;t buy it today.</p>}

      <div className="mt-14 grid gap-x-14 gap-y-8 sm:mt-20 lg:grid-cols-[1fr_1.5fr] lg:items-center">
        <Step n={1} title="Snap" body="Take a few photos: front, back, labels and any flaws. Vintify reads the brand, size, material and condition from them.">
          <p className="mt-3 text-zinc-600">It also squares, brightens and colour-corrects each photo on a clean background. The garment itself is never retouched, so buyers get what they see.</p>
        </Step>
        <div className="grid grid-cols-[0.8fr_1fr] items-end gap-3 sm:gap-5">
          <figure>
            <div className="aspect-3/4 overflow-hidden rounded-xl bg-[linear-gradient(174deg,#776a5c_62%,#51463b_62%)]"><Garment kind="fleece" className="h-full w-full translate-x-[6%] rotate-[9deg] brightness-[.62] saturate-[.7]" /></div>
            <figcaption className="mt-2.5 text-sm text-zinc-600">Your photo</figcaption>
          </figure>
          <figure>
            <div className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-[#eef1f0]"><Garment kind="fleece" className="h-[88%]" /></div>
            <figcaption className="mt-2.5 text-sm font-medium text-ink">What goes on the listing</figcaption>
          </figure>
        </div>
      </div>

      <div className="mt-20 sm:mt-28">
        <Step n={2} title="Review" body="Check the details, price and listings. Change anything you like.">
          <p className="mt-3 text-zinc-600">Prices come from similar listings. Vintify throws out the silly ones, allows for condition, and shows what you would keep after fees.</p>
        </Step>
        <PriceLine />
      </div>

      <div className="mt-20 grid gap-x-14 gap-y-8 sm:mt-28 lg:grid-cols-[1.5fr_1fr] lg:items-center">
        <div className="lg:order-2">
          <Step n={3} title="List" body="Copy each listing across in seconds. Mark it live and Vintify tracks it.">
            <p className="mt-3 text-zinc-600">Every site gets its own title, description, hashtags and form fields. For Vinted and Depop, the browser extension fills in the form and you press Post. With an eBay business account, Vintify posts to eBay for you.</p>
          </Step>
        </div>
        <ListingExample />
      </div>
    </section>
  );
}

function Deals({ free = false }: { free?: boolean }) {
  return (
    <section id="deals" className="scroll-mt-0 bg-field-deep text-white">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <div className="grid gap-x-14 gap-y-4 lg:grid-cols-[1.35fr_1fr] lg:items-end">
          <h2 className="font-display text-4xl leading-[1.02] font-extrabold tracking-[-0.02em] text-balance sm:text-6xl">{free ? "See the profit before you buy" : "Stock that pays for itself, found while you sleep"}</h2>
          <p className="max-w-[52ch] text-lg leading-relaxed">{free ? `Search for a brand you know. Vintify works out what it resells for, then scores the eBay listings going for well under that. You get ${FREE.searches} searches a week for free.`
            : "Tell Vintify what you flip. It values it from real listings, then watches eBay for anything well under that price and tells you when it finds a good one."}</p>
        </div>
        <ul className="mt-12 divide-y divide-white/20 border-y border-white/20">
          {DEALS.map((d) => (
            <li key={d.title} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-x-4 gap-y-1 py-4 sm:grid-cols-[6rem_1.4fr_1fr_auto] sm:gap-x-8">
              <span className="grid aspect-square place-items-center overflow-hidden rounded-lg bg-[#eef1f0] sm:row-auto"><Garment kind={d.kind} hanger={false} className="h-[88%]" /></span>
              <span className="min-w-0"><span className="block text-base leading-snug font-medium sm:text-lg">{d.title}</span><span className="mt-0.5 block text-sm sm:hidden">{d.why}</span></span>
              <span className="hidden sm:block"><span className="block font-medium">{d.why}</span><span className="block text-sm text-white/80">{d.detail}</span></span>
              <span className="text-right"><span className="block font-display text-2xl font-extrabold text-ticket tabular-nums sm:text-3xl">+{d.profit}</span><span className="block text-sm whitespace-nowrap">costs {d.price}</span></span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-white/80">Examples to show how it looks. Profit is the estimate after fees and postage.</p>
      </div>
    </section>
  );
}

const SALES = [
  { title: "Nike hoodie", paid: 6, sold: 22, costs: 0 },
  { title: "Levi's 501 jeans", paid: 8.5, sold: 30, costs: 1.19 },
  { title: "Fleece from my own wardrobe", paid: 0, sold: 18, costs: 0 },
];

/** The free profit tracker, with example sales. */
function Tracker() {
  const pounds = (n: number) => `£${n.toFixed(2)}`;
  const total = SALES.reduce((s, x) => s + x.sold - x.paid - x.costs, 0);
  return (
    <section className="mx-auto grid max-w-6xl gap-x-14 gap-y-10 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1fr_1.35fr] lg:items-center">
      <div>
        <h2 className="font-display text-4xl leading-[1.02] font-extrabold tracking-[-0.02em] text-balance text-ink sm:text-6xl">Know what you really made</h2>
        <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-zinc-700">Write down what you paid and what it sold for on any site. Vintify takes off fees and postage, adds up each month and tax year, and lets you download it all as a spreadsheet.</p>
        <p className="mt-3 font-medium text-ink">Free, for as many things as you sell.</p>
      </div>
      <figure>
        <table className="w-full text-left tabular-nums">
          <thead className="text-sm text-zinc-600"><tr className="border-b border-zinc-300"><th className="py-3 pr-3 font-medium">Sold</th><th className="hidden py-3 pr-3 text-right font-medium sm:table-cell">Paid</th><th className="hidden py-3 pr-3 text-right font-medium sm:table-cell">Sold for</th><th className="hidden py-3 pr-3 text-right font-medium sm:table-cell">Costs</th><th className="py-3 text-right font-medium">You made</th></tr></thead>
          <tbody className="divide-y divide-zinc-200">
            {SALES.map((x) => (
              <tr key={x.title}>
                <td className="py-4 pr-3"><span className="font-medium text-ink">{x.title}</span><span className="block text-sm text-zinc-600 sm:hidden">Paid {pounds(x.paid)}, sold for {pounds(x.sold)}</span></td>
                <td className="hidden py-4 pr-3 text-right text-zinc-700 sm:table-cell">{pounds(x.paid)}</td><td className="hidden py-4 pr-3 text-right text-zinc-700 sm:table-cell">{pounds(x.sold)}</td><td className="hidden py-4 pr-3 text-right text-zinc-700 sm:table-cell">{pounds(x.costs)}</td>
                <td className="py-4 text-right font-display text-xl font-extrabold text-brand-700">+{pounds(x.sold - x.paid - x.costs)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="border-t-2 border-ink"><td className="py-4 font-semibold text-ink">This month</td><td className="hidden sm:table-cell" colSpan={3} /><td className="py-4 text-right font-display text-2xl font-extrabold text-ink">{pounds(total)}</td></tr></tfoot>
        </table>
        <figcaption className="mt-2 text-sm text-zinc-600">Example sales.</figcaption>
      </figure>
    </section>
  );
}
