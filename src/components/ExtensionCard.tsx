"use client";
import { useEffect, useState } from "react";
import { jsonBody, send } from "@/lib/send";
import { EXTENSION_FILE, EXTENSION_ZIP } from "@/lib/extension-version";
import { Check, Copy, Download, KeyRound, Loader2, Puzzle } from "lucide-react";

export default function ExtensionCard({ appUrl }: { appUrl: string }) {
  const [info, setInfo] = useState<{ exists: boolean; created: string | null } | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => { send("/api/extension-key").then((r) => (r.ok ? setInfo(r.data) : setErr(r.error))); }, []);

  async function create() {
    if (info?.exists && !confirm("Create a new key? The old one stops working, so you'll need to paste the new one into the extension.")) return;
    setBusy(true);
    const res = await send("/api/extension-key", jsonBody({}));
    setBusy(false); setErr(res.error);
    if (res.ok) { setKey(res.data.key); setInfo(res.data); }
  }
  async function revoke() {
    setBusy(true);
    const res = await send("/api/extension-key", { method: "DELETE" });
    setBusy(false); setErr(res.error);
    if (res.ok) { setInfo(res.data); setKey(""); }
  }
  const copy = (what: string, text: string) => { navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 1500); };
  // Read the page's own address after mount so the server and browser render the same text.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const address = appUrl || origin;

  return (
    <section className="card p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Puzzle className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
          <div>
            <h2 className="font-semibold text-ink">Your address and key</h2>
            <p className="mt-1 text-sm text-zinc-500">
              The extension asks for these two things so it knows which Vintify account is yours. Keep the key private, like a password.
            </p>
          </div>
        </div>
        <a className="btn-ghost btn-sm shrink-0" href={EXTENSION_ZIP} download={`${EXTENSION_FILE}.zip`}><Download className="h-4 w-4" /> Download</a>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <div className="label">Your Vintify address</div>
          <button className="input flex items-center justify-between text-left" onClick={() => copy("url", address)}>
            <span className="truncate">{address}</span>{copied === "url" ? <Check className="h-4 w-4 text-brand-600" /> : <Copy className="h-4 w-4 text-zinc-400" />}
          </button>
        </div>
        <div>
          <div className="label">Extension key</div>
          {key ? (
            <button className="input flex items-center justify-between text-left font-mono text-xs" onClick={() => copy("key", key)}>
              <span className="truncate">{key}</span>{copied === "key" ? <Check className="h-4 w-4 text-brand-600" /> : <Copy className="h-4 w-4 text-zinc-400" />}
            </button>
          ) : (
            <div className="flex gap-2">
              <button className="btn-primary btn-sm" disabled={busy || !info} onClick={create}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {info?.exists ? "Create new key" : "Create key"}
              </button>
              {info?.exists && <button className="btn-ghost btn-sm" disabled={busy} onClick={revoke}>Turn off</button>}
            </div>
          )}
          <p className="mt-1 text-xs text-zinc-500">
            {err ? <span role="alert" className="text-red-700">{err}</span> : key ? "Copy it now: it won't be shown again." : info?.exists ? `A key is active${info.created ? ` (made ${new Date(info.created).toLocaleDateString("en-GB")})` : ""}.` : "No key yet."}
          </p>
        </div>
      </div>
    </section>
  );
}
