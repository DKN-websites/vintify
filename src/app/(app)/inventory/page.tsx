import { pageUser, runAs } from "@/lib/auth";
import Link from "next/link";
import { Plus, Shirt } from "lucide-react";
import { listItems } from "@/lib/items";
import { ItemCard } from "@/components/ItemCard";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Inventory" };
const FILTERS = ["all", "draft", "ready", "listed", "sold"] as const;

async function InventoryInner({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const status = (await searchParams).status ?? "all";
  const all = listItems();
  const items = status === "all" ? all : all.filter((i) => i.status === status);
  const count = (s: string) => (s === "all" ? all.length : all.filter((i) => i.status === s).length);

  return (
    <div className="space-y-6">
      <PageHeader title="Inventory" subtitle="Every item you own, where it's listed, and what it's worth." actions={<Link href="/new" className="btn-primary"><Plus className="h-4 w-4" /> Add item</Link>} />
      <div className="flex gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-surface p-1 shadow-soft sm:w-fit">
        {FILTERS.map((f) => (
          <Link key={f} href={f === "all" ? "/inventory" : `/inventory?status=${f}`} className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize whitespace-nowrap ${status === f ? "bg-brand-600 text-white shadow-soft" : "text-zinc-600 hover:bg-zinc-100"}`}>
            {f} <span className={status === f ? "text-white/75" : "text-zinc-400"}>{count(f)}</span>
          </Link>
        ))}
      </div>
      {items.length === 0 ? (
        <EmptyState icon={Shirt} title={status === "all" ? "No items yet" : `No ${status} items`} body="Add photos of a piece of clothing and Vintify will identify it, price it and write your listings." action={<Link href="/new" className="btn-primary"><Plus className="h-4 w-4" /> Add your first item</Link>} />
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
