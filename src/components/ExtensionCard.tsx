"use client";
import { useEffect, useState } from "react";
import { EXTENSION_FILE, EXTENSION_ZIP } from "@/lib/extension-version";
import { Check, Copy, Download, KeyRound, Loader2, Puzzle } from "lucide-react";

export default function ExtensionCard({ appUrl }: { appUrl: string }) {
  const [info, setInfo] = useState<{ exists: boolean; created: string | null } | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

  useEffect(() => { fetch("/api/extension-key").then((r) => r.json()).then(setInfo); }, []);

  async function create() {
    if (info?.exists && !confirm("Create a new key? The extension will need the new one.")) return;
    setBusy(true);
    const j = await (await fetch("/api/extension-key", { method: "POST" })).json();
    setKey(j.key); setInfo(j); setBusy(false);
  }
  async function revoke() {
    setBusy(true);
    setInfo(await (await fetch("/api/extension-key", { method: "DELETE" })).json());
    setKey(""); setBusy(false);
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
            <h2 className="font-semibold text-ink">Browser extension (Vinted and Depop)</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Fill Vinted and Depop sell forms from your items, check any listing with the Fakeometer, score deals on the search page you&apos;re looking at, sync sales from your sold page, and, if you switch it on, auto-search your saved deal searches every 30 minutes. It never posts for you.
            </p>
          </div>
        </div>
        <a className="btn-ghost btn-sm shrink-0" href={EXTENSION_ZIP} download={`${EXTENSION_FILE}.zip`}><Download className="h-4 w-4" /> Download</a>
      </div>

      <ol className="mt-4 list-decimal space-y-1 pl-9 text-sm text-zinc-600">
        <li>Download it, then right-click the zip and choose <b>Extract All</b>.</li>
        <li>In Chrome, open <code className="rounded bg-zinc-100 px-1">chrome://extensions</code>, turn on <b>Developer mode</b>, click <b>Load unpacked</b> and pick the unzipped <b>{EXTENSION_FILE}</b> folder (the one with <code className="rounded bg-zinc-100 px-1">manifest.json</code> inside).</li>
        <li>Click the Vintify icon, then paste your address and the key below.</li>
      </ol>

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
            {key ? "Copy it now: it won't be shown again." : info?.exists ? `A key is active${info.created ? ` (made ${new Date(info.created).toLocaleDateString("en-GB")})` : ""}.` : "No key yet."}
          </p>
        </div>
      </div>
    </section>
  );
}
