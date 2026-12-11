"use client";
import { useState } from "react";

export function ResetButton({ id, email }: { id: string; email: string }) {
  const [temp, setTemp] = useState("");
  if (temp) return <span className="font-mono text-xs text-ink" title="Send this to the customer and ask them to sign in">{temp}</span>;
  return (
    <button className="text-xs font-medium text-brand-700 hover:underline" onClick={async () => {
      if (!confirm(`Give ${email} a new temporary password? Their old one stops working.`)) return;
      const r = await fetch(`/api/admin/users/${id}/password`, { method: "POST" });
      const j = await r.json();
      if (r.ok) setTemp(j.password); else alert(j.error);
    }}>Reset password</button>
  );
}
