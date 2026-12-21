"use client";
import { useCallback, useEffect, useState } from "react";

/**
 * Talks to the Vintify browser extension from a Vintify page (extension/bridge.js is the other end).
 * Used by "instant search": the extension looks the search up on Vinted in the user's own browser.
 */
export interface ExtListing { id: string; title: string; price: number; url: string; image?: string | null; brand?: string | null; size?: string | null }
interface Reply { ok: boolean; error?: string; enabled?: boolean; listings?: ExtListing[] }

function ask(type: "hello" | "enable" | "search", data: { q?: string; max?: number | null } = {}, timeout = 5000): Promise<Reply> {
  return new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2);
    const done = (r: Reply) => { clearTimeout(t); window.removeEventListener("message", on); resolve(r); };
    const on = (e: MessageEvent) => {
      if (e.source === window && e.data?.from === "vintify-extension" && e.data.id === id) done(e.data.reply);
    };
    const t = setTimeout(() => done({ ok: false, error: "Vinted took too long to answer. Try again, or open it on Vinted." }), timeout);
    window.addEventListener("message", on);
    window.postMessage({ from: "vintify-page", id, type, ...data }, window.location.origin);
  });
}

/** Searches queue up in the extension, so allow for one already running. */
export const searchVintedNow = (q: string, max: number | null) => ask("search", { q, max }, 70_000);

/** "missing": not installed, or a version older than 1.4 that can't answer. */
export function useInstantSearch() {
  const [status, setStatus] = useState<"checking" | "missing" | "off" | "on">("checking");
  useEffect(() => {
    let live = true;
    const hello = () => ask("hello", {}, 2500).then((r) => { if (live) setStatus((s) => (r.ok ? (r.enabled ? "on" : "off") : s === "checking" ? "missing" : s)); });
    const on = (e: MessageEvent) => { if (e.source === window && e.data?.from === "vintify-extension" && e.data.type === "ready") hello(); };
    window.addEventListener("message", on);
    hello();
    return () => { live = false; window.removeEventListener("message", on); };
  }, []);
  const enable = useCallback(async () => { if ((await ask("enable")).ok) setStatus("on"); }, []);
  return { status, enable };
}
