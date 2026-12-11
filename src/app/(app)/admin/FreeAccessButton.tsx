"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Toggles free Pro access for one customer. Hidden for people paying through Stripe. */
export function FreeAccessButton({ id, email, free }: { id: string; email: string; free: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button disabled={busy} className={`text-xs font-medium hover:underline disabled:opacity-50 ${free ? "text-red-600" : "text-violet-700"}`} onClick={async () => {
      if (free && !confirm(`Take free access away from ${email}? They'll need a paid plan to keep using Vintify.`)) return;
      setBusy(true);
      const r = await fetch(`/api/admin/users/${id}/free`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ on: !free }) });
      setBusy(false);
      if (r.ok) router.refresh(); else alert((await r.json()).error);
    }}>{free ? "Remove free access" : "Give free access"}</button>
  );
}
