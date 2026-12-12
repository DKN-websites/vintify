import Link from "next/link";
import { ArrowRight, Bell, Camera, Check, Layers, LineChart, Radar, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import { Logo } from "@/components/Logo";
import { PlanCards } from "@/components/PlanCards";
import { ThemeToggle } from "@/components/ThemeToggle";
import { optionalUser } from "@/lib/auth";

const CHIP = ["bg-brand-50 text-brand-700", "bg-sky-50 text-sky-700", "bg-violet-50 text-violet-700", "bg-amber-50 text-amber-700", "bg-red-50 text-red-700", "bg-teal-500/10 text-teal-600"];

const FEATURES = [
  { icon: Camera, title: "Identify from a photo", body: "Brand, model, size, material and condition read straight from your photos and labels, flaws included." },
  { icon: LineChart, title: "Price it in seconds", body: "Comparable listings with outliers removed, adjusted for condition. Quick-sale, suggested and max prices, after fees." },
  { icon: Wand2, title: "Photos that sell", body: "Square, bright, colour-corrected shots on a clean background. Honest: the garment itself is never retouched." },
  { icon: Sparkles, title: "Listings written for you", body: "A title, description, hashtags and every form field, tuned to each platform's limits and style." },
  { icon: Layers, title: "Never sell twice", body: "One inventory across Vinted, eBay and Depop. Sell anywhere and every other listing is flagged to remove at once." },
  { icon: Radar, title: "Deal finder", body: "Watches eBay around the clock for underpriced, misspelt and badly listed stock, scored by real profit." },
];

const STEPS = [
  ["Snap", "Take a few photos: front, back, labels and any flaws."],
  ["Review", "Check the details, price and listings. Change anything you like."],
  ["List", "Copy each listing across in seconds. Mark it live and Vintify tracks it."],
];

const FAQ = [
  ["How much does it cost?", "Base is £5 a month for 40 items, and Pro is £14 a month for 150 items with faster, bigger deal searches. Both include every feature, and you can switch or cancel any time from your billing page."],
  ["Does Vintify post to Vinted and Depop for me?", "eBay listings go live in one click through eBay's official API. Vinted and Depop have no public API and ban bots, so the Vintify browser extension fills their sell forms for you and you press Post yourself. That keeps your accounts safe."],
  ["Where do prices come from?", "Live comparable listings from eBay's official API, with outliers removed and a discount applied because asking prices run above sale prices. One-click searches let you check Vinted and Depop yourself."],
  ["Is the deal finder a scraper?", "No. It uses eBay's official search API on a schedule, so nothing breaks when a website changes and nothing breaks the rules. For Vinted and Depop it gives you ready-made searches, and the optional auto-search in the browser extension checks them for you in your own browser."],
  ["Will enhanced photos misrepresent my items?", "No. Colour corrections are capped and nothing on the garment is edited, so stains, pilling and fading stay visible. Buyers get what they see."],
];

export default async function Landing() {
  const user = await optionalUser();
  return (
    <div className="bg-surface">
      <header className="sticky top-0 z-30 border-b border-zinc-100 bg-surface/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Logo />
          <nav className="hidden gap-8 text-sm text-zinc-600 md:flex">
            <a href="#features" className="hover:text-ink">Features</a>
            <a href="#how" className="hover:text-ink">How it works</a>
            <a href="#deals" className="hover:text-ink">Deal finder</a>
            <a href="#pricing" className="hover:text-ink">Pricing</a>
            <a href="#faq" className="hover:text-ink">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <Link href="/dashboard" className="btn-dark">Open app <ArrowRight className="h-4 w-4" /></Link>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login" className="btn-ghost hidden sm:inline-flex">Sign in</Link>
              <Link href="/signup" className="btn-dark">Get started <ArrowRight className="h-4 w-4" /></Link>
            </div>
          )}
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_70%_-10%,var(--color-brand-100),transparent),radial-gradient(40rem_20rem_at_0%_10%,var(--color-violet-50),transparent)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-2 lg:pt-24">
          <div>
            <span className="badge bg-surface text-brand-700 shadow-soft ring-1 ring-brand-200">For Vinted, eBay and Depop sellers</span>
            <h1 className="mt-5 text-4xl leading-[1.05] font-semibold text-ink sm:text-6xl">Snap it. Price it.<br /><span className="bg-gradient-to-r from-brand-500 via-teal-500 to-violet-500 bg-clip-text text-transparent">List it everywhere.</span></h1>
            <p className="mt-5 max-w-lg text-lg text-zinc-600">Vintify turns a few photos into a priced, polished listing for every platform, keeps one inventory so you never sell twice, and finds underpriced stock to flip.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={user ? "/new" : "/signup"} className="btn-primary h-12 px-6 text-base">{user ? "List an item" : "Start from £5 a month"} <ArrowRight className="h-4 w-4" /></Link>
              <a href="#pricing" className="btn-ghost h-12 px-6 text-base">See pricing</a>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-500">
              {["Under a minute per item", "No bots on your accounts", "Honest photos"].map((t) => <span key={t} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-brand-600" /> {t}</span>)}
            </div>
          </div>
          <HeroMock />
        </div>
      </section>

      <section className="border-y border-zinc-100 bg-zinc-50/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-14 gap-y-4 px-4 py-8 text-xl font-semibold text-zinc-400 sm:px-6">
          <span className="text-sm font-medium text-zinc-500">Works with</span><span>Vinted</span><span>eBay</span><span>Depop</span>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold text-ink sm:text-4xl">Everything between the wardrobe and the sale</h2>
          <p className="mt-3 text-lg text-zinc-600">The slow parts of reselling, done for you, with you in control of every listing.</p>
        </div>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }, i) => (
            <div key={title} className="card p-6 transition hover:-translate-y-0.5 hover:shadow-lift">
              <span className={`grid h-11 w-11 place-items-center rounded-xl ${CHIP[i % CHIP.length]}`}><Icon className="h-5 w-5" /></span>
              <h3 className="mt-4 font-semibold text-ink">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="bg-[#0b1215] bg-[radial-gradient(50rem_25rem_at_100%_0%,rgb(16_185_129/0.25),transparent),radial-gradient(40rem_25rem_at_0%_100%,rgb(139_92_246/0.22),transparent)] text-white">
        <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
          <h2 className="text-3xl font-semibold sm:text-4xl">From photo to listed in three steps</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map(([t, b], i) => (
              <div key={t} className="rounded-2xl border border-white/10 bg-white/5 p-6">
                <span className={`grid h-9 w-9 place-items-center rounded-full text-sm font-semibold ${["bg-emerald-500", "bg-sky-500", "bg-violet-500"][i]}`}>{i + 1}</span>
                <h3 className="mt-4 text-lg font-semibold">{t}</h3>
                <p className="mt-1 text-sm text-white/70">{b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="deals" className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2">
        <div>
          <span className="badge bg-amber-50 text-amber-700 ring-1 ring-amber-200">Deal finder</span>
          <h2 className="mt-4 text-3xl font-semibold text-ink sm:text-4xl">Stock that pays for itself, found while you sleep</h2>
          <p className="mt-3 text-lg text-zinc-600">Tell Vintify what you flip. It values it from real listings, then watches for anything well under that price.</p>
          <ul className="mt-6 space-y-3 text-zinc-700">
            {[["Underpriced", "listed well below what it resells for"], ["Misspelt brands", "“Ralph Loren”, “Carhart”: listings most buyers never see"], ["Weak listings", "one blurry photo or a vague title, ready to relist properly"], ["Just listed", "be first to the bargains"]].map(([a, b]) => (
              <li key={a} className="flex gap-3"><Check className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /><span><b className="text-ink">{a}</b>: {b}</span></li>
            ))}
          </ul>
          <div className="mt-6 flex items-center gap-2 text-sm text-zinc-600"><Bell className="h-4 w-4 text-brand-600" /> Get notified when a deal scores 60 or more.</div>
        </div>
        <DealMock />
      </section>

      <section className="bg-brand-50/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center">
          <ShieldCheck className="h-12 w-12 shrink-0 text-brand-600" />
          <div>
            <h2 className="text-2xl font-semibold text-ink">Built to keep your seller accounts safe</h2>
            <p className="mt-2 max-w-3xl text-zinc-600">Vintify only automates what platforms allow. It uses eBay&apos;s official APIs, and never scrapes Vinted or Depop from its servers. The browser extension never posts for you, and its optional auto-search runs slowly in your own browser, only if you switch it on. You stay in control of every post.</p>
          </div>
        </div>
      </section>

      <section id="pricing" className="bg-zinc-50/70">
        <div className="mx-auto max-w-4xl px-4 py-24 sm:px-6">
          <div className="text-center">
            <h2 className="text-3xl font-semibold text-ink sm:text-4xl">Simple pricing</h2>
            <p className="mx-auto mt-3 max-w-xl text-zinc-600">Every feature on both plans. Pick how many items you list a month. Switch or cancel any time.</p>
          </div>
          <div className="mt-12">
            <PlanCards action={(id) => (
              <Link href={user ? `/billing?plan=${id}` : `/signup?plan=${id}`} className={`btn h-11 w-full ${id === "pro" ? "bg-gradient-to-r from-brand-500 to-teal-500 text-white hover:opacity-90" : "btn-dark"}`}>
                Choose {id === "pro" ? "Pro" : "Base"} <ArrowRight className="h-4 w-4" />
              </Link>
            )} />
          </div>
          <p className="mt-6 text-center text-sm text-zinc-500">Payments are handled securely by Stripe. Cancel any time.</p>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
        <h2 className="text-3xl font-semibold text-ink">Questions</h2>
        <div className="mt-8 divide-y divide-zinc-200 border-y border-zinc-200">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-ink">{q}<span className="ml-4 text-zinc-400 transition group-open:rotate-45">+</span></summary>
              <p className="mt-3 text-zinc-600">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="px-4 pb-24 sm:px-6">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-teal-700 to-violet-800 px-6 py-14 sm:px-8 text-center text-white">
          <h2 className="text-3xl font-semibold sm:text-4xl">Your next listing takes a minute</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/80">Upload a few photos and see the price, the photos and the listings for every platform.</p>
          <Link href={user ? "/new" : "/signup"} className="btn mt-8 h-12 bg-surface px-6 text-base text-brand-800 hover:bg-brand-50">{user ? "Start listing" : "Get started"} <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <footer className="border-t border-zinc-100">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-zinc-500 sm:px-6">
          <Logo />
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/terms" className="hover:text-ink">Terms</Link>
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <span>Vintify is not affiliated with Vinted, eBay or Depop.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function HeroMock() {
  return (
    <div className="relative">
      <div className="card overflow-hidden shadow-lift">
        <div className="flex items-center gap-1.5 border-b border-zinc-100 px-4 py-3"><span className="h-2.5 w-2.5 rounded-full bg-zinc-200" /><span className="h-2.5 w-2.5 rounded-full bg-zinc-200" /><span className="h-2.5 w-2.5 rounded-full bg-zinc-200" /><span className="ml-3 text-xs text-zinc-400">vintify · item</span></div>
        <div className="grid gap-5 p-5 sm:grid-cols-[160px_minmax(0,1fr)]">
          <div className="grid aspect-square place-items-center rounded-xl bg-[#ecebe6]">
            <svg viewBox="0 0 120 120" className="w-3/4"><path d="M42 18q18-10 36 0l26 14-8 22-10-6v56H34V48l-10 6-8-22z" fill="#3f5b46" /><path d="M48 19q12 16 24 0" fill="none" stroke="#0003" strokeWidth="3" /><rect x="46" y="70" width="28" height="18" rx="3" fill="#0002" /></svg>
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-brand-700">Identified · 94% sure</div>
            <div className="mt-1 text-lg font-semibold text-ink">Patagonia Synchilla fleece</div>
            <div className="text-sm text-zinc-500">Men&apos;s M · Forest green · Very good</div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[["Quick", "£32"], ["Suggested", "£38"], ["Max", "£45"]].map(([l, v], i) => (
                <div key={l} className={`rounded-xl p-2 ${i === 1 ? "bg-brand-600 text-white" : "bg-zinc-100"}`}><div className="text-[10px] opacity-80">{l}</div><div className="text-lg font-semibold">{v}</div></div>
              ))}
            </div>
          </div>
        </div>
        <div className="border-t border-zinc-100 p-5">
          <div className="flex gap-4 text-sm"><span className="border-b-2 border-brand-600 pb-1 font-medium">Vinted</span><span className="text-zinc-400">eBay</span><span className="text-zinc-400">Depop</span></div>
          <div className="mt-3 rounded-xl bg-zinc-50 p-3 font-mono text-xs leading-relaxed text-zinc-600">Patagonia Synchilla Snap-T fleece in forest green, men&apos;s M. Very good condition, light bobbling on cuffs (pictured). Pit to pit __ cm…<br /><span className="text-brand-700">#patagonia #fleece #gorpcore #outdoor</span></div>
        </div>
      </div>
      <div className="absolute -bottom-6 -left-4 hidden rounded-2xl border border-zinc-200 bg-surface p-3 shadow-lift sm:flex sm:items-center sm:gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-red-50 text-red-600"><Bell className="h-4.5 w-4.5" /></span>
        <div className="text-xs"><div className="font-semibold text-ink">Sold on Depop</div><div className="text-zinc-500">Remove it from Vinted and eBay now</div></div>
      </div>
    </div>
  );
}

function DealMock() {
  const rows = [["Ralph Loren cable knit jumper L", "£9.99", "£31", ["Misspelt", "Underpriced"]], ["Carhartt Detroit jacket", "£28.00", "£54", ["Just listed"]], ["Barbour wax jacket mens", "£35.00", "£63", ["Weak listing"]]] as const;
  return (
    <div className="card divide-y divide-zinc-100 overflow-hidden shadow-lift">
      {rows.map(([t, p, pr, tags]) => (
        <div key={t} className="flex items-center gap-4 p-4">
          <div className="h-14 w-14 shrink-0 rounded-xl bg-gradient-to-br from-zinc-100 to-zinc-200" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-ink">{t}</div>
            <div className="mt-1 flex flex-wrap gap-1">{tags.map((g) => <span key={g} className="badge bg-brand-50 text-brand-700 ring-1 ring-brand-200">{g}</span>)}</div>
          </div>
          <div className="text-right"><div className="text-sm font-semibold">{p}</div><div className="text-xs text-brand-700">+{pr} profit</div></div>
        </div>
      ))}
      <div className="bg-zinc-50 px-4 py-3 text-xs text-zinc-500">Sample results for illustration</div>
    </div>
  );
}
