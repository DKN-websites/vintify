"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, CircleAlert, CreditCard, Loader2, LogOut } from "lucide-react";
import { PlanCards } from "@/components/PlanCards";
import { PLANS, type PlanId } from "@/lib/plans";

interface Props {
  email: string; admin: boolean; current: PlanId | null; status: string | null; periodEnd: string | null;
  used: number; limit: number; hasCustomer: boolean; payments: "live" | "demo" | "off";
}

const FLASH: Record<string, [string, boolean]> = {
  success: ["You're all set. Your plan is active.", true],
  switched: ["Plan changed. Any difference is charged or credited on your next invoice.", true],
  cancelled: ["Checkout cancelled. You haven't been charged.", false],
};

export default function BillingView(p: Props) {
  const params = useSearchParams();
  const flash = FLASH[params.get("status") ?? ""];
  const wanted = params.get("plan");
  const [busy, setBusy] = useState<string>("");
  const [err, setErr] = useState("");

  // Arriving from the pricing page with ?plan=pro and no plan yet: go straight to checkout.
  useEffect(() => {
    if (!p.admin && !p.current && (wanted === "base" || wanted === "pro") && p.payments !== "off" && !params.get("status")) choose(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function choose(plan: PlanId) {
    setBusy(plan); setErr("");
    const r = await fetch("/api/billing/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) });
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

  const renews = p.periodEnd ? new Date(p.periodEnd).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-ink">{p.current || p.admin ? "Plan and billing" : "Choose your plan"}</h1>
        <p className="mt-1 text-zinc-500">{p.email}</p>
      </div>

      {flash && (
        <div className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm ${flash[1] ? "bg-brand-50 text-brand-800" : "bg-amber-50 text-amber-800"}`}>
          {flash[1] ? <CheckCircle2 className="h-4 w-4" /> : <CircleAlert className="h-4 w-4" />} {flash[0]}
          {flash[1] && <a href="/dashboard" className="ml-auto font-semibold hover:underline">Go to dashboard →</a>}
        </div>
      )}
      {err && <div className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}
      {p.payments === "demo" && <div className="rounded-2xl bg-zinc-100 px-4 py-3 text-sm text-zinc-700">Test mode: Stripe isn&apos;t connected, so choosing a plan switches it on without payment.</div>}
      {p.payments === "off" && !p.admin && <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Payments open soon. Check back shortly.</div>}

      {p.admin ? (
        <div className="card p-6">
          <h2 className="font-semibold text-ink">You&apos;re the owner</h2>
          <p className="mt-1 text-sm text-zinc-500">Your account has Pro for free. Subscribers and revenue are on the Admin page.</p>
          <div className="mt-4 flex gap-2"><a className="btn-primary" href="/admin">Open admin <ArrowRight className="h-4 w-4" /></a><a className="btn-ghost" href="/dashboard">Dashboard</a></div>
        </div>
      ) : (
        <>
          {p.current && (
            <div className="card flex flex-wrap items-center gap-6 p-6">
              <div className="min-w-0 flex-1">
                <div className="text-sm text-zinc-500">Current plan</div>
                <div className="mt-0.5 text-xl font-semibold text-ink">{PLANS[p.current].name} <span className="text-base font-normal text-zinc-500">· {p.status === "comp" ? "free" : `£${(PLANS[p.current].pricePence / 100).toFixed(0)}/month`}</span></div>
                <div className="mt-1 text-sm text-zinc-500">
                  {p.status === "past_due" ? <span className="text-amber-700">Your last payment failed. Update your card to keep access.</span> : p.status === "comp" ? "Free access, given by the Vintify team" : renews ? `Renews ${renews}` : "Active"}
                </div>
              </div>
              <div className="w-full sm:w-64">
                <div className="flex justify-between text-sm"><span className="text-zinc-500">Items this month</span><span className="font-medium text-ink">{p.used} / {p.limit}</span></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, (p.used / Math.max(1, p.limit)) * 100)}%` }} /></div>
              </div>
              {p.hasCustomer && p.payments === "live" && (
                <button className="btn-ghost" onClick={portal} disabled={!!busy}>
                  {busy === "portal" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Card, invoices, cancel
                </button>
              )}
            </div>
          )}

          <PlanCards current={p.current} action={(id) => (
            p.current === id ? (
              <button className={`btn h-11 w-full ${id === "pro" ? "bg-white/10 text-white" : "bg-zinc-100 text-zinc-500"}`} disabled>Current plan</button>
            ) : (
              <button className={`btn h-11 w-full ${id === "pro" ? "bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:opacity-90" : "btn-dark"}`} onClick={() => choose(id)} disabled={!!busy || p.payments === "off"}>
                {busy === id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {p.current ? (id === "pro" ? "Upgrade to Pro" : "Switch to Base") : `Choose ${PLANS[id].name}`}
              </button>
            )
          )} />
        </>
      )}

      <div className="flex justify-center">
        <button className="btn-ghost btn-sm" onClick={signOut}><LogOut className="h-4 w-4" /> Sign out</button>
      </div>
    </div>
  );
}
