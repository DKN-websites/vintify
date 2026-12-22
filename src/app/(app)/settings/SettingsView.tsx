"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CircleAlert, ExternalLink, Loader2, LogOut, Plug, Puzzle, ShieldCheck } from "lucide-react";
import { jsonBody, send, type Sent } from "@/lib/send";
import { PageHeader } from "@/components/ui";
import { ChangePassword } from "./ChangePassword";

interface Status {
  configured: boolean; connected: boolean; username: string | null; postcode: string;
  policies: { names: Record<string, string> } | null; missing: string[]; error: string | null; lastSalesCheck: string | null;
}

const MSG: Record<string, [string, boolean]> = {
  connected: ["eBay connected.", true],
  declined: ["eBay sign-in was cancelled.", false],
  state_mismatch: ["eBay sign-in expired. Please try again.", false],
  error: ["eBay sign-in failed. Check your eBay keys and RuName, then try again.", false],
  not_configured: ["Add EBAY_CLIENT_ID, EBAY_CLIENT_SECRET and EBAY_RUNAME to the server first.", false],
};

function Row({ ok, label, children }: { ok: boolean; label: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3">
      {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> : <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />}
      <div className="min-w-0 flex-1"><div className="text-sm font-medium text-ink">{label}</div>{children && <div className="mt-1 text-sm text-zinc-500">{children}</div>}</div>
    </div>
  );
}

export default function SettingsView({ ai, ebayKeys, email, planName, admin, appUrl }: { ai: boolean; ebayKeys: boolean; email: string; planName: string; admin: boolean; appUrl: string }) {
  const params = useSearchParams();
  const flash = MSG[params.get("ebay") ?? ""];
  const [s, setS] = useState<Status | null>(null);
  const [postcode, setPostcode] = useState("");
  const [postage, setPostage] = useState("3.49");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const load = async () => {
    const res = await send<Status>("/api/ebay/status");
    if (!res.ok) return setErr(res.error);
    setS(res.data); setPostcode(res.data.postcode);
  };
  useEffect(() => { load(); }, []);

  async function act(name: string, fn: () => Promise<Sent<unknown>>) {
    setBusy(name); setErr("");
    const res = await fn();
    if (res.ok) await load(); else setErr(res.error);
    setBusy("");
  }
  const post = (url: string, body?: unknown) => send(url, body ? jsonBody(body) : { method: "POST" });

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" subtitle="Connections, eBay selling and your account." />
      {flash && <div className={`rounded-xl p-3 text-sm ${flash[1] ? "bg-brand-50 text-brand-800" : "bg-amber-50 text-amber-800"}`}>{flash[0]}</div>}
      {err && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</div>}

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-ink">eBay selling</h2>
            <p className="text-sm text-zinc-500">Publish listings to eBay in one click, and mark items sold automatically when they sell there.</p>
          </div>
          {s?.connected ? (
            <button className="btn-ghost" disabled={!!busy} onClick={() => act("disc", () => post("/api/ebay/disconnect"))}>Disconnect</button>
          ) : (
            <a className={`btn-primary ${s && !s.configured ? "pointer-events-none opacity-50" : ""}`} href="/api/ebay/connect"><Plug className="h-4 w-4" /> Connect eBay</a>
          )}
        </div>
        {!s ? <Loader2 className="mt-4 h-5 w-5 animate-spin text-zinc-400" /> : (
          <div className="mt-4 divide-y divide-zinc-100 border-t border-zinc-100">
            <Row ok={s.configured} label={s.configured ? "eBay selling is switched on" : "eBay selling isn't switched on yet"}>
              {s.configured ? "Client ID, secret and RuName are set." : admin ? <EbaySetupSteps appUrl={appUrl} /> : "The Vintify team is switching this on. Check back soon."}
            </Row>
            <Row ok={s.connected} label={s.connected ? `Connected${s.username && s.username !== "connected" ? ` as ${s.username}` : ""}` : "Not connected"}>{!s.connected && "Sign in with eBay to let Vintify list and track sales for your account."}</Row>
            {s.connected && (
              <>
                <Row ok={Boolean(s.postcode)} label="Item location">
                  <div className="flex gap-2">
                    <input className="input max-w-40" placeholder="Postcode" value={postcode} onChange={(e) => setPostcode(e.target.value)} />
                    <button className="btn-ghost" disabled={!!busy || !postcode} onClick={() => act("pc", () => post("/api/ebay/status", { postcode }))}>Save</button>
                  </div>
                </Row>
                <Row ok={Boolean(s.policies)} label="Postage, payment and returns policies">
                  {s.policies ? (
                    <span>Using {Object.entries(s.policies.names).map(([k, v]) => `${k}: “${v}”`).join(", ")}.</span>
                  ) : (
                    <div className="space-y-2">
                      <p>eBay needs these to publish listings. Create them in eBay Seller Hub, or let Vintify create simple ones: Royal Mail 2nd Class, immediate payment, no returns.</p>
                      <div className="flex items-center gap-2">
                        <span className="text-xs">Postage £</span>
                        <input className="input max-w-24" type="number" step="0.01" min="0" value={postage} onChange={(e) => setPostage(e.target.value)} />
                        <button className="btn-ghost" disabled={!!busy} onClick={() => act("pol", () => post("/api/ebay/policies", { postage }))}>{busy === "pol" && <Loader2 className="h-4 w-4 animate-spin" />} Create policies</button>
                      </div>
                    </div>
                  )}
                  {s.error && <p className="mt-1 text-red-600">{s.error}</p>}
                </Row>
                <Row ok label="Sale detection">Vintify checks eBay for new orders every 30 minutes and flags your Vinted and Depop listings to remove. If an item sells on Vinted or Depop, Vintify ends the eBay listing for you.</Row>
              </>
            )}
          </div>
        )}
      </section>

      <a href="/extension" className="card flex items-center gap-3 p-5 transition hover:shadow-lift">
        <Puzzle className="h-5 w-5 shrink-0 text-lime-500" />
        <span className="min-w-0 flex-1"><span className="block font-semibold text-ink">Chrome extension for Vinted and Depop</span><span className="text-sm text-zinc-500">Download it, set it up and manage your key.</span></span>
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
          <button className="btn-ghost" onClick={async () => { await post("/api/auth/logout"); window.location.href = "/"; }}><LogOut className="h-4 w-4" /> Sign out</button>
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
