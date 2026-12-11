"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ImagePlus, Loader2, Sparkles } from "lucide-react";

export default function NewItem() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [upgrade, setUpgrade] = useState(false);
  const [drag, setDrag] = useState(false);

  const add = (list: FileList | null) => list && setFiles((f) => [...f, ...Array.from(list).filter((x) => x.type.startsWith("image/") || /\.(heic|heif)$/i.test(x.name))].slice(0, 12));

  async function submit() {
    setBusy(true);
    setError("");
    const fd = new FormData();
    files.forEach((f) => fd.append("photos", f));
    const res = await fetch("/api/items", { method: "POST", body: fd });
    const j = await res.json();
    if (!res.ok) {
      setError(j.error + (j.upgrade ? " " : ""));
      setUpgrade(!!j.upgrade);
      setBusy(false);
      return;
    }
    router.push(`/items/${j.id}?auto=1`);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">New item</h1>
        <p className="text-sm text-zinc-500">Add up to 12 photos: front, back, the brand label, the size and care labels, and any flaws close up.</p>
      </div>
      <label
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        className={`card flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed p-12 transition hover:border-brand-500 text-center ${drag ? "border-brand-500 bg-brand-50" : ""}`}
      >
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><ImagePlus className="h-7 w-7" /></span>
        <span className="font-medium">Drop photos here or click to choose</span>
        <span className="text-xs text-zinc-500">JPG, PNG, WebP or HEIC</span>
        <input type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={(e) => add(e.target.files)} />
      </label>
      {files.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {files.map((f, i) => (
            <div key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={URL.createObjectURL(f)} alt="" className="aspect-square w-full rounded-lg object-cover" />
              <button onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-black/60 px-2 text-xs text-white">✕</button>
            </div>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}{upgrade && <a href="/billing" className="ml-1 font-semibold underline">See plans</a>}</p>}
      <button className="btn-primary h-12 w-full text-base" disabled={!files.length || busy} onClick={submit}>
        {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Uploading and enhancing photos…</> : <><Sparkles className="h-4 w-4" /> Price it and write my listings</>}
      </button>
    </div>
  );
}
