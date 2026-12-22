"use client";
import { useState } from "react";
import { jsonBody, send } from "@/lib/send";

export function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<[string, boolean] | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const r = await send("/api/account/password", jsonBody({ current, password }));
    setBusy(false);
    if (r.ok) { setCurrent(""); setPassword(""); }
    setMsg(r.ok ? ["Password changed. Your other devices are signed out.", true] : [r.error, false]);
  }
  return (
    <form onSubmit={save} className="card space-y-4 p-6">
      <div><h2 className="font-semibold text-ink">Change password</h2><p className="text-sm text-zinc-500">This also signs you out everywhere else.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="cur">Current password</label><input id="cur" className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></div>
        <div><label className="label" htmlFor="new">New password</label><input id="new" className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
      </div>
      {msg && <p role={msg[1] ? "status" : "alert"} className={`text-sm ${msg[1] ? "text-brand-700" : "text-red-600"}`}>{msg[0]}</p>}
      <button className="btn-ghost" disabled={busy || !current || !password}>Change password</button>
    </form>
  );
}
