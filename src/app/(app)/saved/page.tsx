import { pageUser, runAs } from "@/lib/auth";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { listDeals } from "@/lib/deals";
import { DealCard } from "@/components/DealCard";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Saved" };

function SavedInner() {
  const saved = listDeals("saved");
  const bought = listDeals("bought");
  const profit = saved.reduce((s, d) => s + d.est_profit, 0);
  return (
    <div className="space-y-8">
      <PageHeader title="Saved" subtitle={saved.length ? `${saved.length} saved deals worth about £${profit.toFixed(0)} in profit` : "Deals you've bookmarked to decide on later"} />
      {saved.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{saved.map((d) => <DealCard key={d.id} deal={d} />)}</div>
      ) : (
        <EmptyState icon={Bookmark} title="Nothing saved yet" body="Tap the bookmark on any deal to keep it here while you decide." action={<Link href="/deals" className="btn-primary">Browse deals</Link>} />
      )}
      {bought.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-ink">Bought</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{bought.map((d) => <DealCard key={d.id} deal={d} />)}</div>
        </section>
      )}
    </div>
  );
}

export default async function Saved() {
  const { user } = await pageUser();
  return runAs(user, () => SavedInner());
}
