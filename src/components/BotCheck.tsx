"use client";
import { useCallback, useEffect, useRef, useState } from "react";

interface TurnstileApi {
  render(el: HTMLElement, o: Record<string, unknown>): string | undefined;
  reset(id: string): void;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: TurnstileApi } }

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const PATIENCE_MS = 8000;

let loading: Promise<void> | null = null;
function loadScript() {
  return (loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; s.remove(); reject(new Error("blocked")); };
    document.head.appendChild(s);
  }));
}

/**
 * Cloudflare's check for a form. Send `token` with the form, and call `again` when the form is refused, because
 * each token works once. `ready` also turns true when the check is slow or blocked, so nobody is stuck with a
 * dead button; the server then decides.
 */
export function useBotCheck(siteKey: string) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  const [token, setToken] = useState("");
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    let gone = false;
    const timer = setTimeout(() => setWaited(true), PATIENCE_MS);
    loadScript().then(() => {
      if (gone || !box.current || !window.turnstile) return;
      widget.current = window.turnstile.render(box.current, {
        sitekey: siteKey,
        size: "flexible",
        theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
        callback: (t: string) => setToken(t),
        "expired-callback": () => setToken(""),
        "error-callback": (code: string) => { console.warn("Turnstile error", code); setToken(""); setWaited(true); return true; },
      });
    }).catch(() => setWaited(true));
    return () => {
      gone = true;
      clearTimeout(timer);
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = undefined;
    };
  }, [siteKey]);

  const again = useCallback(() => {
    setToken("");
    if (widget.current) window.turnstile?.reset(widget.current);
  }, []);

  return { token, ready: !siteKey || !!token || waited, again, box: siteKey ? <div ref={box} className="min-h-[65px]" /> : null };
}
