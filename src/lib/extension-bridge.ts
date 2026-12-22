"use client";
import { useEffect, useState } from "react";

/**
 * Talks to the Vintify browser extension from a Vintify page (extension/bridge.js is the other end).
 * "Search Vinted": the user's own click opens the search on Vinted, the extension reads that page
 * once, sends the listings here and brings the user back.
 */
export interface ExtListing { id: string; title: string; price: number; url: string; image?: string | null; brand?: string | null; size?: string | null }
interface Reply { ok: boolean; error?: string; visit?: boolean; listings?: ExtListing[] }

function ask(id: string, type: "hello" | "visit", answer: "hello" | "result", q: string | undefined, timeout: number): Promise<Reply> {
  return new Promise((resolve) => {
    const done = (r: Reply) => { clearTimeout(t); window.removeEventListener("message", on); resolve(r); };
    const on = (e: MessageEvent) => {
      if (e.source !== window || e.data?.from !== "vintify-extension" || e.data.id !== id) return;
      if (e.data.type === answer || !e.data.reply?.ok) done(e.data.reply);
    };
    const t = setTimeout(() => done({ ok: false, error: "The results didn't come back from Vinted. Try again, or look through them on Vinted." }), timeout);
    window.addEventListener("message", on);
    window.postMessage({ from: "vintify-page", id, type, q }, window.location.origin);
  });
}
const newId = () => Math.random().toString(36).slice(2);

/** Call from the click that opens vintedUrl(). Resolves when the extension has read the page. */
export const vintedVisit = (q: string) => ask(newId(), "visit", "result", q, 45_000);

export const vintedUrl = (q: string, max: number | null) =>
  `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(q)}&order=newest_first${max ? `&price_to=${max}&currency=GBP` : ""}`;

/** "missing": not installed, or a version older than 1.7 that can't do this. */
export function useVintedVisit() {
  const [status, setStatus] = useState<"checking" | "missing" | "ready">("checking");
  useEffect(() => {
    let live = true;
    const hello = () => ask(newId(), "hello", "hello", undefined, 2500).then((r) => { if (live) setStatus((s) => (r.ok && r.visit ? "ready" : s === "checking" ? "missing" : s)); });
    const on = (e: MessageEvent) => { if (e.source === window && e.data?.from === "vintify-extension" && e.data.type === "ready") hello(); };
    window.addEventListener("message", on);
    hello();
    return () => { live = false; window.removeEventListener("message", on); };
  }, []);
  return status;
}
