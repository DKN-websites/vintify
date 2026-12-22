import { Zap, Bot, Download, PencilLine, Radar, ScanSearch, RefreshCw, MonitorSmartphone, BellRing, Store } from "lucide-react";
import { EXTENSION_FILE, EXTENSION_VERSION, EXTENSION_ZIP } from "@/lib/extension-version";
import ExtensionCard from "@/components/ExtensionCard";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Chrome extension" };

const FEATURES = [
  { icon: Zap, title: "Bring Vinted results back", body: "Press Search Vinted on the Search page. Vinted opens, the extension reads that page and takes you back to Vintify with the results." },
  { icon: PencilLine, title: "Fill sell forms", body: "On the Vinted or Depop sell page, pick an item and it fills the photos, title, description and price. You press Post." },
  { icon: ScanSearch, title: "Fakeometer on any listing", body: "Open a Vinted or Depop listing and click Check this listing to see the fake risk and whether it's worth buying." },
  { icon: Radar, title: "Score deals", body: "On search results, every listing on screen gets a profit score. Save the good ones to your Deals." },
  { icon: Store, title: "Your listings in one place", body: "Open your own Vinted or Depop page and add it to Selling, so you see everything you have up on one screen." },
  { icon: RefreshCw, title: "Spot sales", body: "On your sold page, it marks sold items in Vintify and tells you where else to take them down." },
  { icon: BellRing, title: "Auto-search", body: "Switch it on and every 30 minutes it checks your saved deal searches on Vinted in a background tab, saves the good deals and alerts you." },
];

export default function ExtensionPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Chrome extension" subtitle="A free add-on for Chrome on a computer. It puts a Vintify button on Vinted and Depop, so you don't have to copy and paste. It acts when you click, on pages you've opened, plus auto-search and watching your own pages if you switch them on." />

      <section className="card p-5 sm:p-6">
        <h2 className="font-semibold text-ink">What it does</h2>
        <dl className="mt-4 grid gap-x-10 gap-y-5 md:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex gap-3">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" />
              <div><dt className="font-medium text-ink">{title}</dt><dd className="mt-0.5 text-sm leading-relaxed text-zinc-600">{body}</dd></div>
            </div>
          ))}
        </dl>
      </section>

      <section className="card p-6">
        <h2 className="flex items-center gap-2 font-semibold text-ink"><Download className="h-5 w-5 text-brand-600" /> Install it in 2 minutes</h2>
        <ol className="mt-4 grid gap-x-10 gap-y-4 md:grid-cols-2">
          {[
            <>Click <a href={EXTENSION_ZIP} download={`${EXTENSION_FILE}.zip`} className="font-semibold text-brand-700 underline">Download the extension</a> (version {EXTENSION_VERSION}).</>,
            <>Find <b>{EXTENSION_FILE}.zip</b> in your Downloads. Right-click it and choose <b>Extract All</b> (Mac: double-click it).</>,
            <>In Chrome, go to <code className="rounded bg-zinc-100 px-1">chrome://extensions</code> and turn on <b>Developer mode</b> (top right). Type that address into the bar at the top, where you&apos;d type a website. Chrome needs this for add-ons that don&apos;t come from its own shop.</>,
            <>Click <b>Load unpacked</b> and choose the extracted <b>{EXTENSION_FILE}</b> folder. If an older Vintify is there, press <b>Remove</b> on it first. The window only shows folders, so it may look empty inside: just click <b>Select Folder</b>.</>,
            <>Click the puzzle piece in Chrome&apos;s toolbar and <b>pin</b> Vintify.</>,
            <>Create your key below, click the green V icon, paste your address and key, and click <b>Save and test</b>.</>,
          ].map((step, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed text-zinc-700">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-field text-xs font-semibold text-white">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 flex items-center gap-2 text-xs text-zinc-500"><MonitorSmartphone className="h-4 w-4 shrink-0" /> Works in Chrome, Edge and Brave on a computer. Phones don&apos;t support extensions; use the Fakeometer page with screenshots instead.</p>
      </section>

      <ExtensionCard appUrl={process.env.APP_URL ?? ""} />

      <p className="flex items-center gap-2 text-xs text-zinc-500"><Bot className="h-4 w-4 shrink-0" /> The extension never presses Post for you. Auto-search and Watch my pages are off until you switch them on: they open one page at a time in a background tab of your browser, read it and close it. Vinted and Depop don&apos;t allow automated browsing, so use it at your own risk.</p>
    </div>
  );
}
