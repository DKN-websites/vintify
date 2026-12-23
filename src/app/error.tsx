"use client";
import { useEffect } from "react";

/** Shown if a page outside the app breaks. Pages inside it have their own, so the menu stays. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="grid min-h-[60dvh] place-items-center p-6">
      <div role="alert" className="max-w-sm text-center">
        <h1 className="text-2xl font-semibold text-ink">Something went wrong</h1>
        <p className="mt-2 text-sm text-zinc-600">Nothing you saved has been lost. Try again, and if it keeps happening, sign out and back in.</p>
        {error.digest && <p className="mt-2 text-xs text-zinc-600">Reference: {error.digest}</p>}
        <div className="mt-6 flex justify-center gap-2"><button className="btn-primary" onClick={reset}>Try again</button><a href="/dashboard" className="btn-ghost">Dashboard</a></div>
      </div>
    </main>
  );
}
