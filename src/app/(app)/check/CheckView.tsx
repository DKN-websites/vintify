"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ImagePlus, Link2, Share2, Loader2, ScanSearch, X } from "lucide-react";
import { CheckReport, type Res } from "@/components/CheckReport";
import { PageHeader } from "@/components/ui";


export default function CheckView() {
  const [files, setFiles] = useState<File[]>([]);
  const [url, setUrl] = useState("");
  const [useExt, setUseExt] = useState(false);
  const [price, setPrice] = useState("");
  const [postage, setPostage] = useState("2.89");
  const [source, setSource] = useState("vinted");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [upgrade, setUpgrade] = useState(false);
  const [result, setResult] = useState<Res | null>(null);
  const linkSite = /vinted\./i.test(url) ? "vinted" : /depop\.com/i.test(url) ? "depop" : /ebay\./i.test(url) ? "ebay" : null;

  const params = useSearchParams();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [autoRun, setAutoRun] = useState(false);

  // Arrived from "Share → Vintify" (Android) or a ?url= link: load what was shared and check it straight away.
  useEffect(() => {
    (async () => {
      let link = params.get("url") ?? "";
      let shared: File[] = [];
      if (params.get("shared") && "caches" in window) {
        const cache = await caches.open("vintify-share");
        const meta = await (await cache.match("/shared/meta"))?.json().catch(() => null) as { count: number; link: string } | null;
        if (meta) {
          link ||= meta.link;
          for (let i = 0; i < meta.count; i++) {
            const r = await cache.match(`/shared/photo-${i}`);
            if (r) shared.push(new File([await r.blob()], decodeURIComponent(r.headers.get("x-name") ?? `photo-${i}.jpg`), { type: r.headers.get("content-type") ?? "image/jpeg" }));
          }
          await caches.delete("vintify-share");
        }
      }
      shared = shared.slice(0, 8);
      if (shared.length) setFiles(shared);
      if (link) {
        setUrl(link);
        if (/depop\.com/i.test(link)) setSource("depop"); else if (/vinted\./i.test(link)) setSource("vinted"); else if (/ebay\.|ebay\.us/i.test(link)) { setSource("ebay"); setPostage(""); }
      }
      // Run automatically when there's something checkable: photos, or an eBay link.
      if (shared.length || /ebay\./i.test(link) || /ebay\.us/i.test(link)) setAutoRun(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (autoRun) { setAutoRun(false); formRef.current?.requestSubmit(); } }, [autoRun]);

  const add = (list: FileList | null) => list && setFiles((f) => [...f, ...Array.from(list).filter((x) => x.type.startsWith("image/") || /\.(heic|heif)$/i.test(x.name))].slice(0, 8));

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setUpgrade(false); setUseExt(false); setResult(null);
    const fd = new FormData();
    files.forEach((f) => fd.append("photos", f));
    if (url.trim()) fd.append("url", url.trim());
    fd.append("price", price); fd.append("postage", postage); fd.append("source", source);
    const res = await fetch("/api/check", { method: "POST", body: fd });
    const j = await res.json().catch(() => ({ error: "Something went wrong. Please try again." }));
    setBusy(false);
    if (!res.ok) { setError(j.error ?? "Something went wrong."); setUpgrade(!!j.upgrade); setUseExt(!!j.useExtension); return; }
    if (j.id) { router.push(`/check/${j.id}`); return; }
    setResult(j);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Fakeometer and Worth it" subtitle="Found something to flip? Paste the link or add the photos. Vintify checks how likely it is to be fake and whether it's worth buying." />

      <form ref={formRef} onSubmit={run} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <div className="card p-4">
            <label className="block"><span className="label">Paste a listing link</span>
              <div className="relative mt-1">
                <Link2 className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-zinc-400" />
                <input type="url" inputMode="url" className="input pl-9" placeholder="https://www.ebay.co.uk/itm/…" value={url}
                  onChange={(e) => { const v = e.target.value; setUrl(v); if (/depop\.com/i.test(v)) setSource("depop"); else if (/vinted\./i.test(v)) setSource("vinted"); else if (/ebay\./i.test(v)) { setSource("ebay"); setPostage(""); } }} />
              </div>
            </label>
            <p className="mt-2 text-xs text-zinc-500">
              {linkSite === "vinted" || linkSite === "depop"
                ? <>Vinted and Depop don&apos;t let other sites read their listings. Open the link in Chrome and click <b>Vintify</b>, then <b>Check this listing</b>, or add screenshots below.</>
                : <>eBay links are read automatically: photos, price and postage. For Vinted and Depop, use the Vintify extension&apos;s <b>Check this listing</b> button, or add screenshots below.</>}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-medium text-zinc-400"><span className="h-px flex-1 bg-zinc-200" />or add photos<span className="h-px flex-1 bg-zinc-200" /></div>
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}
            className="card flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed p-8 text-center transition hover:border-brand-500 sm:p-10"
          >
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-400 to-fuchsia-500 text-white shadow-soft"><ImagePlus className="h-6 w-6" /></span>
            <span className="font-medium">Add photos or screenshots</span>
            <span className="max-w-sm text-xs text-zinc-500">Best: the logo, the brand label, the care and wash tags, and any badges or zips close up. Up to 8.</span>
            <input type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={(e) => add(e.target.files)} />
          </label>
          {files.length > 0 && (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {files.map((f, i) => (
                <div key={i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={URL.createObjectURL(f)} alt="" className="aspect-square w-full rounded-lg object-cover" />
                  <button type="button" aria-label="Remove photo" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"><X className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card space-y-4 p-5">
          <label className="block"><span className="label">Where is it listed?</span>
            <select className="input mt-1" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="vinted">Vinted</option><option value="depop">Depop</option><option value="ebay">eBay</option><option value="other">Somewhere else</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">Asking price £</span><input className="input mt-1" inputMode="decimal" placeholder={linkSite === "ebay" ? "From the link" : "e.g. 25"} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
            <label className="block"><span className="label">Postage £</span><input className="input mt-1" inputMode="decimal" placeholder={linkSite === "ebay" ? "From the link" : ""} value={postage} onChange={(e) => setPostage(e.target.value)} /></label>
          </div>
          <p className="text-xs text-zinc-500">{source === "vinted" ? "Includes Vinted's buyer protection fee (70p + 5%). " : ""}Leave the price empty to see the most you should pay.</p>
          <button className="btn-primary h-11 w-full" disabled={(!files.length && !url.trim()) || busy}>
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Checking…</> : <><ScanSearch className="h-4 w-4" /> Check it</>}
          </button>
          {error && <p className="text-sm text-red-600">{error}{upgrade && <a href="/billing" className="ml-1 font-semibold underline">See plans</a>}{useExt && <a href="/settings" className="ml-1 font-semibold underline">Get the extension</a>}</p>}
          <p className="text-[11px] leading-relaxed text-zinc-400">Each check uses one item from your monthly allowance. Photos are checked and then discarded.</p>
        </div>
      </form>

      {result && <CheckReport {...result} />}

      <section className="card flex gap-3 p-5 text-sm text-zinc-600 lg:hidden">
        <Share2 className="mt-0.5 h-5 w-5 shrink-0 text-violet-500" />
        <div>
          <div className="font-semibold text-ink">Check from your phone in one tap</div>
          <p className="mt-1"><b>Android:</b> in Chrome, tap ⋮ then <b>Add to Home screen</b> (or <b>Install app</b>). Then in Vinted, Depop, eBay or your gallery, tap <b>Share</b> and pick <b>Vintify</b>. Screenshots and eBay links are checked straight away.</p>
          <p className="mt-1"><b>iPhone:</b> take screenshots of the listing, then add them here with <b>Add photos</b> (choose <b>Photo Library</b>). You can also add Vintify to your home screen from Safari&apos;s Share menu.</p>
        </div>
      </section>
    </div>
  );
}

