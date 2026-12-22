"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ExternalLink, LogOut, Puzzle, ShieldCheck } from "lucide-react";
import { send } from "@/lib/send";
import { PageHeader } from "@/components/ui";
import { EbaySelling, Row } from "./EbaySelling";
import { ChangePassword } from "./ChangePassword";

const MSG: Record<string, [string, boolean]> = {
  connected: ["eBay is connected. Check the steps below to finish setting it up.", true],
  declined: ["You cancelled the eBay sign-in, so nothing was connected. Press Connect eBay to try again.", false],
  state_mismatch: ["That eBay sign-in took too long. Press Connect eBay to try again.", false],
  error: ["eBay didn't finish signing you in. Wait a minute, then press Connect eBay again.", false],
  not_configured: ["Connecting eBay isn't switched on yet. You can still copy your listings into eBay yourself.", false],
};

export default function SettingsView({ ai, ebayKeys, email, planName, canPost, admin, appUrl }: { ai: boolean; ebayKeys: boolean; email: string; planName: string; canPost: boolean; admin: boolean; appUrl: string }) {
  const params = useSearchParams();
  const flash = MSG[params.get("ebay") ?? ""];
  const [err, setErr] = useState("");

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" subtitle="Set up eBay, get the browser extension and manage your account." />
      {flash && <div className={`rounded-xl p-3 text-sm ${flash[1] ? "bg-brand-50 text-brand-800" : "bg-amber-50 text-amber-800"}`}>{flash[0]}</div>}
      {err && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</div>}

      <EbaySelling canPost={canPost} ownerSetup={admin ? <EbaySetupSteps appUrl={appUrl} /> : null} />

      <a href="/extension" className="card flex items-center gap-3 p-5 transition hover:shadow-lift">
        <Puzzle className="h-5 w-5 shrink-0 text-lime-500" />
        <span className="min-w-0 flex-1"><span className="block font-semibold text-ink">Chrome extension for Vinted and Depop</span><span className="text-sm text-zinc-500">A free add-on for Chrome on a computer that fills in the Vinted and Depop sell forms for you.</span></span>
        <ExternalLink className="h-4 w-4 text-zinc-400" />
      </a>

      {admin && <section className="card p-6">
        <h2 className="font-semibold text-ink">Server connections (only you see this)</h2>
        <div className="mt-2 divide-y divide-zinc-100">
          <Row ok={ai} label="Claude AI (identify items, write listings)">{ai ? "Live" : "Demo mode: add ANTHROPIC_API_KEY."}</Row>
          <Row ok={ebayKeys} label="eBay prices and deal finder">{ebayKeys ? "Live" : "Demo mode: add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET."}</Row>
          <Row ok={Boolean(appUrl)} label="Public address">{appUrl ? <a className="inline-flex items-center gap-1 text-brand-700 hover:underline" href={appUrl}>{appUrl} <ExternalLink className="h-3.5 w-3.5" /></a> : "Set APP_URL (for example https://vintify.uk) so eBay can fetch your photos."}</Row>
        </div>
      </section>}

      <ChangePassword />

      <section className="card flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex min-w-0 items-center gap-3">
          <ShieldCheck className="h-5 w-5 shrink-0 text-brand-600" />
          <div className="min-w-0"><h2 className="font-semibold text-ink">Account</h2><p className="text-sm break-words text-zinc-500">{email} · {planName} · <a href="/billing" className="text-brand-700 hover:underline">Plan and billing</a></p></div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!admin && <button className="btn-ghost text-red-600" onClick={async () => {
            if (!confirm("Delete your account? This cancels your plan and permanently deletes your items and photos.")) return;
            const r = await send("/api/account", { method: "DELETE" });
            if (r.ok) window.location.href = "/"; else setErr(r.error);
          }}>Delete account</button>}
          <button className="btn-ghost" onClick={async () => { await send("/api/auth/logout", { method: "POST" }); window.location.href = "/"; }}><LogOut className="h-4 w-4" /> Sign out</button>
        </div>
      </section>
    </div>
  );
}

/** Owner-only: the one-off eBay developer setup, in plain steps. */
function EbaySetupSteps({ appUrl }: { appUrl: string }) {
  const base = (appUrl || (typeof window !== "undefined" ? window.location.origin : "https://vintify.uk")).replace(/\/$/, "");
  const urls: [string, string][] = [
    ["Your privacy policy URL", `${base}/privacy`],
    ["Your auth accepted URL", `${base}/api/ebay/callback`],
    ["Your auth declined URL", `${base}/api/ebay/callback`],
  ];
  const [copied, setCopied] = useState("");
  const copy = async (v: string) => { await navigator.clipboard.writeText(v); setCopied(v); setTimeout(() => setCopied(""), 1200); };
  return (
    <div className="space-y-2 text-zinc-600">
      <p>One-off setup (only you see this):</p>
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>Go to <a className="text-brand-700 underline" href="https://developer.ebay.com/my/keys" target="_blank" rel="noreferrer">developer.ebay.com → Application Keys</a> and sign in.</li>
        <li>In the <b>Production</b> box, click <b>User Tokens</b>.</li>
        <li>Open <b>Get a Token from eBay via Your Application</b> and click the link to add a redirect URL (if eBay asks you to confirm your address, do that and press <b>Continue to create RuName</b>).</li>
        <li>Pick <b>OAuth</b> (not Auth&apos;n&apos;Auth) and paste these three addresses:
          <div className="mt-1 space-y-1">
            {urls.map(([k, v]) => (
              <div key={k} className="flex flex-wrap items-center gap-2 text-xs"><span className="w-44 shrink-0">{k}</span><code className="min-w-0 rounded bg-zinc-100 px-1.5 py-0.5 break-all">{v}</code><button className="text-brand-700 hover:underline" onClick={() => copy(v)}>{copied === v ? "Copied" : "Copy"}</button></div>
            ))}
          </div>
        </li>
        <li>Press <b>Save</b>. Copy the <b>RuName</b> shown on the left (it looks like <code>Your_Name-YourApp-PRD-abc123</code>).</li>
        <li>In Railway, open the Vintify service → <b>Variables</b> → add <code>EBAY_RUNAME</code> with that RuName. Railway restarts the site.</li>
        <li>Come back here and press <b>Connect eBay</b>.</li>
      </ol>
    </div>
  );
}
