import Link from "next/link";
import type { Item } from "@/lib/items";
import { PLATFORM_RULES } from "@/lib/platforms";
import { PLATFORMS } from "@/lib/types";
import { PAPER, STATUS_BADGE, STATUS_LABEL } from "./ui";

export function ItemCard({ item: i }: { item: Item }) {
  const p = i.photos[0];
  const delist = i.platform_listings.some((l) => l.status === "needs_delist");
  return (
    <Link href={`/items/${i.id}`} className="group card overflow-hidden transition hover:shadow-lift">
      <div className="relative aspect-[4/5] overflow-hidden bg-zinc-100">
        {p && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/files/${p.enhanced_file ?? p.original_file}`} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        )}
        <span className={`badge absolute top-3 left-3 ${STATUS_BADGE[i.status]}`}>{STATUS_LABEL[i.status]}</span>
        {delist && <span className="badge absolute top-3 right-3 bg-[#dc2626] text-white">Take down</span>}
      </div>
      <div className="p-4">
        <div className="line-clamp-2 min-h-10 text-sm font-semibold text-ink">{i.attributes ? `${i.attributes.brand} ${i.attributes.model_name || ""} ${i.attributes.item_type}`.replace(/\s+/g, " ") : "Not identified yet"}</div>
        <div className="mt-1 flex items-center justify-between text-sm">
          <span className="text-zinc-600">{i.attributes?.size ? `Size ${i.attributes.size}` : "No size"}</span>
          <span className="font-semibold text-ink tabular-nums">{i.pricing ? `£${i.pricing.suggested_price}` : "Unpriced"}</span>
        </div>
        {i.platform_listings.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {[...i.platform_listings].sort((a, b) => PLATFORMS.indexOf(a.platform) - PLATFORMS.indexOf(b.platform)).map((l) => (
              // The site's own colour while it's up there; otherwise the state it's in.
              <span key={l.platform} className={`badge ${l.status === "live" ? `${PAPER[l.platform]} text-ticket-ink` : l.status === "delisted" ? `${STATUS_BADGE.delisted} line-through` : STATUS_BADGE[l.status]}`}>{PLATFORM_RULES[l.platform].name}<span className="sr-only"> {l.status.replace("_", " ")}</span></span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
