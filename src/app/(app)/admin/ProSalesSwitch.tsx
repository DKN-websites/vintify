"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonBody, send } from "@/lib/send";

/** Turns new Pro sign-ups on or off for everyone. */
export function ProSalesSwitch({ open }: { open: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    setBusy(true); setError("");
    const r = await send("/api/admin/pro-sales", jsonBody({ on: !open }));
    setBusy(false);
    if (r.ok) router.refresh(); else setError(r.error);
  }
  return (
    <div className="card flex flex-wrap items-center gap-4 p-5">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="font-semibold text-ink">{open ? "Pro sign-ups are on" : "Pro sign-ups are paused"}</h2>
        <p className="mt-1 text-sm text-zinc-600">{open
          ? "Anyone can buy Pro. Pause it if the AI stops working, for example when the API credit runs out."
          : "Nobody new can buy Pro, and the site says the AI is unavailable. Turn it on once your API credit is topped up and a test item works. People who already have Pro aren't affected."}</p>
        {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
      </div>
      <button className={open ? "btn-ghost" : "btn-primary"} onClick={toggle} disabled={busy}>{open ? "Pause sign-ups" : "Turn on sign-ups"}</button>
    </div>
  );
}
