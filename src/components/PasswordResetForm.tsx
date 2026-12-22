"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { jsonBody, send } from "@/lib/send";
import { useBotCheck } from "./BotCheck";

/** "forgot" asks for an email and sends a link. "reset" is where the link goes. */
export function PasswordResetForm({ step, canEmail, contact, siteKey = "" }: { step: "forgot" | "reset"; canEmail: boolean; contact: string; siteKey?: string }) {
  const token = useSearchParams().get("token") ?? "";
  const forgot = step === "forgot";
  const bot = useBotCheck(siteKey);
  const [value, setValue] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await send(`/api/auth/${step}`, jsonBody(forgot ? { email: value, botToken: bot.token } : { token, password: value }), 30_000);
    if (!r.ok) { setErr(r.error); setBusy(false); bot.again(); return; }
    if (forgot) setSent(true); else window.location.href = "/dashboard";
  }

  const title = forgot ? "Reset your password" : "Choose a new password";
  const box = "card w-full max-w-sm space-y-4 p-7";
  if (forgot && !canEmail) return (
    <div className={box}>
      <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
      <p className="text-sm text-zinc-600">{contact ? <>Email <a className="font-medium text-brand-700 underline" href={`mailto:${contact}`}>{contact}</a> from the address on your account and we&apos;ll reset it for you.</> : "Password resets aren't switched on yet. Please check back soon."}</p>
      <Link href="/login" className="btn-ghost w-full">Back to sign in</Link>
    </div>
  );
  if (sent) return (
    <div className={box} role="status">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Check your email</h1>
      <p className="text-sm text-zinc-600">If {value} has a Vintify account, a link is on its way. It works for an hour. Look in your spam folder if it isn&apos;t there in a few minutes.</p>
      <Link href="/login" className="btn-ghost w-full">Back to sign in</Link>
    </div>
  );
  return (
    <form onSubmit={submit} className={box}>
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-1 text-sm text-zinc-500">{forgot ? "We'll email you a link to choose a new one." : "You'll be signed out on your other devices."}</p>
      </div>
      <div>
        <label className="label" htmlFor="v">{forgot ? "Email" : "New password"}</label>
        <input id="v" className="input" type={forgot ? "email" : "password"} autoFocus autoComplete={forgot ? "email" : "new-password"} minLength={forgot ? undefined : 8} value={value} onChange={(e) => setValue(e.target.value)} required />
        {!forgot && <p className="mt-1 text-xs text-zinc-500">At least 8 characters.</p>}
      </div>
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err} {!forgot && <Link href="/forgot" className="underline">Get a new link</Link>}</p>}
      {bot.box}
      <button className="btn-primary w-full" disabled={busy || !bot.ready || !value}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {forgot ? "Send the link" : "Save password"}</button>
      {forgot && <p className="text-center text-sm"><Link className="font-medium text-brand-700 hover:underline" href="/login">Back to sign in</Link></p>}
    </form>
  );
}
