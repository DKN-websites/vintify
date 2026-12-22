"use client";
import { useEffect, useState } from "react";
import { BellRing, Loader2 } from "lucide-react";

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
type State = "loading" | "off" | "on" | "iphone" | "blocked" | "none";

/** Switches alerts on or off for this phone or computer. iPhones need Vintify on the Home Screen first. */
export function AlertsButton() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const iphone = /iPhone|iPad/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(iphone ? "iphone" : "none");
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.getRegistration();
      setState((await reg?.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setState("none"));
  }, []);

  async function on() {
    setBusy(true); setErr("");
    try {
      const allowed = await Notification.requestPermission();
      if (allowed !== "granted") { if (allowed === "denied") setState("blocked"); return; }
      const { key } = await (await fetch("/api/push")).json();
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
      const res = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
      if (!res.ok) { await sub.unsubscribe(); throw new Error((await res.json()).error); }
      setState("on");
    } catch (e) {
      setErr((e as Error).message || "Couldn't switch alerts on.");
    } finally { setBusy(false); }
  }
  async function off() {
    setBusy(true);
    try {
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setState("off");
    } finally { setBusy(false); }
  }

  if (state === "loading" || state === "none") return null;
  const text = {
    off: "Get an alert on this device when something sells, or when it's time to post or freshen up a listing.",
    on: "Alerts are on for this device.",
    iphone: "To get alerts on your iPhone, tap Share, then Add to Home Screen. Open Vintify from there and come back to this page.",
    blocked: "Alerts are blocked for Vintify on this device. Allow notifications for this site in your browser settings.",
  }[state];
  return (
    <div className="card flex flex-wrap items-center gap-3 p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><BellRing className="h-5 w-5" /></span>
      <p className="min-w-0 flex-1 basis-48 text-sm text-zinc-600">{text}{err && <span className="block text-red-700">{err}</span>}</p>
      {state === "off" && <button className="btn-primary" onClick={on} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Turn on alerts</button>}
      {state === "on" && <button className="btn-ghost btn-sm" onClick={off} disabled={busy}>Turn off</button>}
    </div>
  );
}
