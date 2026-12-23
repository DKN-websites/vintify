"use client";
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { jsonBody, send } from "@/lib/send";
import { Loader2 } from "lucide-react";
import { useBotCheck } from "./BotCheck";

export function AuthForm({ mode, siteKey }: { mode: "login" | "signup"; siteKey: string }) {
  const params = useSearchParams();
  const plan = params.get("plan");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const bot = useBotCheck(siteKey);
  const signup = mode === "signup";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const res = await send(`/api/auth/${mode}`, jsonBody({ email, password: pw, botToken: bot.token }), 30_000);
    const j = res.data;
    if (!res.ok) { setErr(res.error); setBusy(false); bot.again(); return; }
    const next = params.get("next");
    window.location.href = signup ? (plan === "pro" && !j.admin ? "/billing?plan=pro" : "/dashboard")
      : next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  }

  const q = plan ? `?plan=${encodeURIComponent(plan)}` : "";
  return (
    <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-7">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{signup ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-1 text-sm text-zinc-500">{signup ? (plan === "pro" ? "Next you’ll pay for Pro. Cancel any time." : "Free to start, no card needed.") : "Sign in to Vintify."}</p>
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" className="input" type="email" autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div>
        <label className="label" htmlFor="pw">Password</label>
        <input id="pw" className="input" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} value={pw} onChange={(e) => setPw(e.target.value)} required />
        {signup && <p className="mt-1 text-xs text-zinc-500">At least 8 characters.</p>}
      </div>
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {!signup && <p className="text-sm"><Link className="font-medium text-brand-700 hover:underline" href="/forgot">Forgotten your password?</Link></p>}
      {bot.box}
      <button className="btn-primary w-full" disabled={busy || !bot.ready || !email || !pw}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {signup ? "Create account" : "Sign in"}</button>
      <p className="text-center text-sm text-zinc-500">
        {signup ? <>Already have an account? <Link className="font-medium text-brand-700 hover:underline" href={`/login${q}`}>Sign in</Link></>
          : <>New to Vintify? <Link className="font-medium text-brand-700 hover:underline" href={`/signup${q}`}>Create an account</Link></>}
      </p>
      {signup && <p className="text-center text-xs text-zinc-600">By signing up you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.</p>}
    </form>
  );
}
