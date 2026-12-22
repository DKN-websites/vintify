"use client";
import { useEffect, useState } from "react";

/**
 * Talks to the Vintify browser extension from a Vintify page (extension/bridge.js is the other end).
 * "Search Vinted": the user's own click opens the search on Vinted, the extension reads that page
 * once, sends the listings here and brings the user back.
 */
export interface ExtListing { id: string; title: string; price: number; url: string; image?: string | null; brand?: string | null; size?: string | null }
interface Reply { ok: boolean; error?: string; visit?: boolean; version?: string; listings?: ExtListing[] }

/**
 * Asks and waits for a reply that `accept`s. More than one copy of the extension can answer (an old
 * one left installed, or one that was just replaced), so other replies don't end the wait: `giveUp`
 * is how long to keep listening after one of those.
 */
function ask(type: "hello" | "visit", q: string | undefined, accept: (r: Reply, type: string) => boolean, timeout: number, giveUp: number): Promise<Reply> {
  return new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2);
    let other: Reply | null = null, started = false;
    const done = (r: Reply) => { clearTimeout(t); window.removeEventListener("message", on); resolve(r); };
    const on = (e: MessageEvent) => {
      if (e.source !== window || e.data?.from !== "vintify-extension" || e.data.id !== id || !e.data.reply) return;
      const r = e.data.reply as Reply;
      if (accept(r, e.data.type)) return done(r);
      if (e.data.type === "visit" && r.ok) { started = true; return; } // it's expecting the page: keep waiting
      other ??= r;
      setTimeout(() => { if (!started) done(other!); }, giveUp);
    };
    const t = setTimeout(() => done(other ?? { ok: false, error: "The results didn't come back from Vinted. Try again, or look through them on Vinted." }), timeout);
    window.addEventListener("message", on);
    window.postMessage({ from: "vintify-page", id, type, q }, window.location.origin);
  });
}

/** Call from the click that opens vintedUrl(). Resolves when the extension has read the page. */
export const vintedVisit = (q: string) => ask("visit", q, (_r, type) => type === "result", 45_000, 1000);

export const vintedUrl = (q: string, max: number | null) =>
  `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(q)}&order=newest_first${max ? `&price_to=${max}&currency=GBP` : ""}`;

/** "old" comes with the version that answered. "missing": no Vintify extension answered on this page. */
export type VisitStatus = { state: "checking" | "missing" | "ready" } | { state: "old"; version: string };
export function useVintedVisit() {
  const [status, setStatus] = useState<VisitStatus>({ state: "checking" });
  useEffect(() => {
    let live = true;
    const hello = async () => {
      const r = await ask("hello", undefined, (x) => x.ok && !!x.visit, 4000, 1500);
      if (!live) return;
      setStatus((s) => (r.visit ? { state: "ready" } : s.state === "ready" ? s : r.version ? { state: "old", version: r.version } : s.state === "old" ? s : { state: "missing" }));
    };
    const on = (e: MessageEvent) => { if (e.source === window && e.data?.from === "vintify-extension" && e.data.type === "ready") hello(); };
    window.addEventListener("message", on);
    hello();
    return () => { live = false; window.removeEventListener("message", on); };
  }, []);
  return status;
}
