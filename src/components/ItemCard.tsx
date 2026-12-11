import Link from "next/link";
import type { Item } from "@/lib/items";
import { PLATFORM_RULES } from "@/lib/platforms";
import { STATUS_BADGE } from "./ui";

export function ItemCard({ item: i }: { item: Item }) {
  const p = i.photos[0];
  const delist = i.platform_listings.some((l) => l.status === "needs_delist");
  return (
    <Link href={`/items/${i.id}`} className="group card overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift">
      <div className="relative aspect-[4/5] overflow-hidden bg-zinc-100">
        {p && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/files/${p.enhanced_file ?? p.original_file}`} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        )}
        <span className={`badge absolute top-3 left-3 bg-surface/95 shadow-soft ${STATUS_BADGE[i.status]}`}>{i.status}</span>
        {delist && <span className="badge absolute top-3 right-3 bg-red-600 text-white">Delist now</span>}
      </div>
      <div className="p-4">
        <div className="truncate text-sm font-semibold text-ink">{i.attributes ? `${i.attributes.brand} ${i.attributes.model_name || ""} ${i.attributes.item_type}`.replace(/\s+/g, " ") : "Not identified yet"}</div>
        <div className="mt-1 flex items-center justify-between text-sm">
          <span className="text-zinc-500">{i.attributes?.size ? `Size ${i.attributes.size}` : "—"}</span>
          <span className="font-semibold text-ink">{i.pricing ? `£${i.pricing.suggested_price}` : "Unpriced"}</span>
        </div>
        {i.platform_listings.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {i.platform_listings.map((l) => (
              <span key={l.platform} title={l.status.replace("_", " ")} className={`badge ${STATUS_BADGE[l.status]}`}>{PLATFORM_RULES[l.platform].name}</span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
