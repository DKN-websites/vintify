"use client";
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, CircleAlert, CreditCard, Loader2, LogOut } from "lucide-react";
import { PlanCards } from "@/components/PlanCards";
import type { UsageRow } from "@/lib/allowance";
import { PLANS, PRO, gbp, type PlanId } from "@/lib/plans";
import { jsonBody, send } from "@/lib/send";

interface Props {
  email: string; admin: boolean; current: PlanId; status: string | null; periodEnd: string | null; cancelAt: string | null; canRefund: boolean;
  usage: UsageRow[]; hasCustomer: boolean; payments: "live" | "demo" | "off"; proOpen: boolean;
}

const FLASH: Record<string, [string, boolean]> = {
  success: ["You're all set. Your plan is active.", true],
  ended: ["Your plan is cancelled. If you're due a refund, it will reach your card within 14 days.", false],
  switched: ["Plan changed. Any difference is charged or credited on your next invoice.", true],
  cancelled: ["Checkout cancelled. You haven't been charged.", false],
};

export default function BillingView(p: Props) {
  const params = useSearchParams();
  const flash = FLASH[params.get("status") ?? ""];
  const wanted = params.get("plan");
  const [busy, setBusy] = useState<string>("");
  const [err, setErr] = useState("");
  const canBuy = !p.admin && p.current !== "pro" && p.proOpen && p.payments !== "off";
  // Arriving from the pricing page with ?plan=pro opens the summary they agree to before paying.
  const [review, setReview] = useState(canBuy && wanted === "pro" && !params.get("status"));
  const [agreed, setAgreed] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  async function cancel(stopNow: boolean) {
    setBusy(stopNow ? "stop" : "cancel"); setErr("");
    const r = await send("/api/billing/cancel", jsonBody({ stopNow }));
    if (r.ok) window.location.href = stopNow ? "/billing?status=ended" : "/billing";
    else { setErr(r.error); setBusy(""); }
  }

  async function choose() {
    setBusy("pro"); setErr("");
    const r = await fetch("/api/billing/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: "pro", agreed }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.url) { window.location.href = j.url; return; }
    setErr(j.error ?? "Couldn't start checkout."); setBusy("");
  }
  async function portal() {
    setBusy("portal"); setErr("");
    const r = await fetch("/api/billing/portal", { method: "POST" });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.url) { window.location.href = j.url; return; }
    setErr(j.error ?? "Couldn't open billing."); setBusy("");
  }
  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }

  const day = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
  const renews = p.periodEnd ? day(p.periodEnd) : null;
  const paying = !p.admin && p.current !== "free" && p.status !== "comp";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-ink">Plan and billing</h1>
        <p className="mt-1 text-zinc-500">{p.email}</p>
      </div>

      {flash && (
        <div className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm ${flash[1] ? "bg-brand-50 text-brand-800" : "bg-amber-50 text-amber-800"}`}>
          {flash[1] ? <CheckCircle2 className="h-4 w-4" /> : <CircleAlert className="h-4 w-4" />} {flash[0]}
          {flash[1] && <a href="/dashboard" className="ml-auto font-semibold hover:underline">Go to dashboard →</a>}
        </div>
      )}
      {err && <div className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}
      {p.payments === "demo" && <div className="rounded-2xl bg-zinc-100 px-4 py-3 text-sm text-zinc-700">Test mode: Stripe isn&apos;t connected, so choosing Pro switches it on without payment.</div>}
      {!p.proOpen && !p.admin && p.current !== "pro" && <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">AI is unavailable right now, so new Pro sign-ups are paused. Searching on the Free plan still works.</div>}
      {p.proOpen && p.payments === "off" && !p.admin && <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Pro opens soon. You can use the Free plan until then.</div>}

      {p.admin ? (
        <div className="card p-6">
          <h2 className="font-semibold text-ink">You&apos;re the owner</h2>
          <p className="mt-1 text-sm text-zinc-500">Your account has Pro for free. Subscribers and revenue are on the Admin page.</p>
          <div className="mt-4 flex gap-2"><a className="btn-primary" href="/admin">Open admin <ArrowRight className="h-4 w-4" /></a><a className="btn-ghost" href="/dashboard">Dashboard</a></div>
        </div>
      ) : (
        <>
          <div className="card flex flex-wrap items-center gap-6 p-6">
            <div className="min-w-0 flex-1">
              <div className="text-sm text-zinc-500">Current plan</div>
              <div className="mt-0.5 text-xl font-semibold text-ink">{PLANS[p.current].name} {p.current !== "free" && <span className="text-base font-normal text-zinc-500">· {p.status === "comp" ? "free" : `${gbp(PLANS[p.current].pricePence)}/month`}</span>}</div>
              <div className="mt-1 text-sm text-zinc-500">
                {p.current === "free" ? "No card needed" : p.status === "past_due" ? <span className="text-amber-700">Your last payment failed. Update your card to keep access.</span> : p.status === "comp" ? "Free access, given by the Vintify team" : p.cancelAt ? `Cancelled. You have it until ${day(p.cancelAt)}` : renews ? `Renews ${renews}` : "Active"}
              </div>
            </div>
            <div className="w-full space-y-3 sm:w-64">
              {p.usage.map((u) => (
                <div key={u.label}>
                  <div className="flex justify-between text-sm"><span className="text-zinc-500"><span className="inline-block first-letter:uppercase">{u.label}</span> this {u.per}</span><span className="font-medium text-ink">{u.used} / {u.limit}</span></div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, (u.used / Math.max(1, u.limit)) * 100)}%` }} /></div>
                </div>
              ))}
            </div>
            {p.hasCustomer && p.payments === "live" && (
              <button className="btn-ghost" onClick={portal} disabled={!!busy}>
                {busy === "portal" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Card and invoices
              </button>
            )}
            {paying && !p.cancelAt && !cancelling && <button className="btn-ghost" onClick={() => setCancelling(true)}>Cancel plan</button>}
          </div>

          {cancelling && (
            <div className="card space-y-4 p-6">
              <h2 className="font-semibold text-ink">Cancel your plan</h2>
              <p className="text-sm text-zinc-600">You keep {PLANS[p.current].name} until {renews ?? "the end of the month you\u2019ve paid for"}, then move to Free. Your items stay in your account.</p>
              {p.canRefund && <p className="text-sm text-zinc-600">You&apos;re in your first 14 days, so you can stop today instead and get your money back, less a share for the days you&apos;ve had.</p>}
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary" disabled={!!busy} onClick={() => cancel(false)}>{busy === "cancel" && <Loader2 className="h-4 w-4 animate-spin" />} Cancel{renews ? ` on ${renews}` : ""}</button>
                {p.canRefund && <button className="btn-ghost" disabled={!!busy} onClick={() => cancel(true)}>{busy === "stop" && <Loader2 className="h-4 w-4 animate-spin" />} Stop today and get a refund</button>}
                <button className="btn-ghost" disabled={!!busy} onClick={() => setCancelling(false)}>Keep my plan</button>
              </div>
            </div>
          )}

          {review && canBuy && (
            <div className="card space-y-4 border-2 border-brand-600 p-6" id="review">
              <h2 className="text-lg font-semibold text-ink">Before you pay</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-zinc-700">
                <li><b>{gbp(PRO.pricePence)} today, then {gbp(PRO.pricePence)} every month</b> until you cancel. There&apos;s no minimum term.</li>
                <li>Cancel any time on this page. You keep Pro until the end of the month you&apos;ve paid for.</li>
                <li>You can change your mind within 14 days and get your money back, less a share for the days you&apos;ve had.</li>
                <li>We&apos;ll email you a reminder about every six months, a week before a payment.</li>
              </ul>
              <label className="flex items-start gap-3 text-sm text-zinc-700">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                <span>Start Pro today, before the 14 days are up. I understand that if I cancel in that time, I pay for the days I had.</span>
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button className="btn-primary h-11" onClick={choose} disabled={!!busy || !agreed}>{busy === "pro" && <Loader2 className="h-4 w-4 animate-spin" />} Subscribe and pay {gbp(PRO.pricePence)} a month</button>
                <span className="text-sm text-zinc-500">Pay by card through Stripe. <Link href="/terms" className="underline">Terms</Link></span>
              </div>
            </div>
          )}

          {p.current === "pro" && p.usage[0]?.per === "month" && <p className="text-sm text-zinc-600">You joined Pro early, so you keep your {p.usage[0].limit} items and checks a month instead of the weekly limits below.</p>}
          {p.current === "base" && <p className="text-sm text-zinc-600">Base is no longer sold, but yours stays the same for as long as you keep it.</p>}
          <PlanCards current={p.current} action={(id) => (
            p.current === id ? (
              <button className={`btn h-11 w-full ${id === "pro" ? "bg-white/10 text-white" : "bg-zinc-100 text-zinc-500"}`} disabled>Current plan</button>
            ) : id === "pro" ? (
              <button className="btn-ticket h-11 w-full" onClick={() => { setReview(true); window.scrollTo({ top: 0, behavior: "smooth" }); }} disabled={!!busy || !canBuy}>
                {p.proOpen ? "Upgrade to Pro" : "Paused for now"}
              </button>
            ) : <p className="text-sm text-zinc-600">You go back to Free if you cancel your plan.</p>
          )} />
        </>
      )}

      <div className="flex justify-center">
        <button className="btn-ghost btn-sm" onClick={signOut}><LogOut className="h-4 w-4" /> Sign out</button>
      </div>
    </div>
  );
}
