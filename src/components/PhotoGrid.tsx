"use client";
import { useEffect, useState } from "react";
import { ImageIcon, X } from "lucide-react";

/** Small previews of photos picked but not uploaded yet, each with a remove button. */
export function PhotoGrid({ files, onRemove, className }: { files: File[]; onRemove: (index: number) => void; className: string }) {
  if (!files.length) return null;
  return (
    <div className={`grid gap-2 ${className}`}>
      {files.map((f, i) => <Preview key={`${f.name}-${f.lastModified}-${f.size}-${i}`} file={f} onRemove={() => onRemove(i)} />)}
    </div>
  );
}

function Preview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u); setFailed(false);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <div className="relative">
      {failed ? (
        // Most browsers can't show iPhone HEIC photos. Vintify converts them after upload.
        <div className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg bg-zinc-100 p-1 text-center text-[11px] leading-tight text-zinc-600">
          <ImageIcon className="h-5 w-5" aria-hidden="true" />{/\.hei[cf]$/i.test(file.name) || /hei[cf]/.test(file.type) ? "iPhone photo, no preview" : "No preview"}
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        url && <img src={url} alt="" onError={() => setFailed(true)} className="aspect-square w-full rounded-lg object-cover" />
      )}
      <button type="button" aria-label="Remove photo" onClick={onRemove} className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"><X className="h-3.5 w-3.5" /></button>
    </div>
  );
}
