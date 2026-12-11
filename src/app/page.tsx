import Link from "next/link";
import { listItems } from "@/lib/items";
import { PLATFORM_RULES } from "@/lib/platforms";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-stone-100 text-stone-700",
  ready: "bg-sky-100 text-sky-800",
  listed: "bg-brand-100 text-brand-700",
  sold: "bg-violet-100 text-violet-800",
};

export default function Home() {
  const items = listItems();
  const toDelist = items.flatMap((i) => i.platform_listings.filter((l) => l.status === "needs_delist").map((l) => ({ item: i, l })));
  const listed = items.filter((i) => i.status === "listed");
  const value = listed.reduce((s, i) => s + (i.pricing?.suggested_price ?? 0), 0);

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Inventory</h1>
          <p className="text-sm text-stone-500">
            {items.length} items · {listed.length} live · £{value} listed value · {items.filter((i) => i.status === "sold").length} sold
          </p>
        </div>
        <Link href="/new" className="btn-primary">+ New item</Link>
      </div>

      {toDelist.length > 0 && (
        <div className="card border-red-300 bg-red-50 p-4">
          <p className="font-medium text-red-800">Remove these listings now to avoid selling twice:</p>
          <ul className="mt-2 space-y-1 text-sm text-red-800">
            {toDelist.map(({ item, l }) => (
              <li key={item.id + l.platform}>
                <Link className="underline" href={`/items/${item.id}`}>{item.attributes?.brand} {item.attributes?.item_type}</Link>{" "}
                sold on {item.sold_platform && PLATFORM_RULES[item.sold_platform].name}; still live on <b>{PLATFORM_RULES[l.platform].name}</b>
              </li>
            ))}
          </ul>
        </div>
      )}

      {items.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-lg font-medium">No items yet</p>
          <p className="mt-1 text-sm text-stone-500">Upload photos of a piece of clothing to price it and write its listings.</p>
          <Link href="/new" className="btn-primary mt-4">Add your first item</Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((i) => {
            const p = i.photos[0];
            return (
              <Link key={i.id} href={`/items/${i.id}`} className="card overflow-hidden transition hover:shadow-md">
                {p && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/files/${p.enhanced_file ?? p.original_file}`} alt="" className="aspect-square w-full object-cover" />
                )}
                <div className="space-y-1 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">
                      {i.attributes ? `${i.attributes.brand} ${i.attributes.item_type}` : "Not identified yet"}
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[i.status]}`}>{i.status}</span>
                  </div>
                  <div className="text-sm text-stone-500">
                    {i.attributes?.size && `Size ${i.attributes.size} · `}
                    {i.pricing ? `£${i.pricing.suggested_price}` : "unpriced"}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
