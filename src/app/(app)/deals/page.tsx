import { pageUser, runAs } from "@/lib/auth";
import { listDeals, listWatches } from "@/lib/deals";
import { ebayEnabled } from "@/lib/pricing";
import DealsView from "./DealsView";

export const metadata = { title: "Deal finder" };

function DealsPageInner({ q, auto }: { q: string; auto: boolean }) {
  return <DealsView initialQuery={q} initialWatches={listWatches()} initialDeals={listDeals("active")} live={ebayEnabled()} auto={auto} />;
}

export default async function DealsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user, plan } = await pageUser();
  const q = ((await searchParams).q ?? "").slice(0, 100);
  return runAs(user, () => DealsPageInner({ q, auto: plan.scanMinutes != null }));
}
