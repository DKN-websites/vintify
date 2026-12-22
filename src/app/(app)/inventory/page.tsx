import { pageUser, runAs } from "@/lib/auth";
import Link from "next/link";
import { Plus, Shirt } from "lucide-react";
import { listItems } from "@/lib/items";
import { ItemCard } from "@/components/ItemCard";
import { EmptyState, PageHeader, SEGMENTS, segment } from "@/components/ui";

export const metadata = { title: "Inventory" };
const FILTERS = ["all", "draft", "ready", "listed", "sold"] as const;
const LABEL = { all: "All", draft: "Not finished", ready: "Ready to post", listed: "For sale", sold: "Sold" };

async function InventoryInner({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const status = (await searchParams).status ?? "all";
  const all = listItems();
  const items = status === "all" ? all : all.filter((i) => i.status === status);
  const count = (s: string) => (s === "all" ? all.length : all.filter((i) => i.status === s).length);

  return (
    <div className="space-y-6">
      <PageHeader title="Inventory" subtitle="Every item you've added, where it's for sale and what it's worth." actions={<Link href="/new" className="btn-primary"><Plus className="h-4 w-4" /> Add item</Link>} />
      <div className={SEGMENTS}>
        {FILTERS.map((f) => (
          <Link key={f} href={f === "all" ? "/inventory" : `/inventory?status=${f}`} aria-current={status === f ? "page" : undefined} className={segment(status === f)}>
            {LABEL[f]} <span className="tabular-nums">{count(f)}</span>
          </Link>
        ))}
      </div>
      {items.length === 0 ? (
        <EmptyState icon={Shirt} title={status === "all" ? "No items yet" : `Nothing under “${LABEL[status as keyof typeof LABEL] ?? status}”`} body="Add photos of a piece of clothing and Vintify will identify it, price it and write your listings." action={<Link href="/new" className="btn-primary"><Plus className="h-4 w-4" /> Add your first item</Link>} />
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{items.map((i) => <ItemCard key={i.id} item={i} />)}</div>
      )}
    </div>
  );
}

export default async function Inventory(props: Parameters<typeof InventoryInner>[0]) {
  const { user } = await pageUser();
  return runAs(user, () => InventoryInner(props));
}
