import { pageUser, runAs } from "@/lib/auth";
import { listDeals, listWatches } from "@/lib/deals";
import { ebayEnabled } from "@/lib/pricing";
import DealsView from "./DealsView";

export const metadata = { title: "Deal finder" };

function DealsPageInner() {
  return <DealsView initialWatches={listWatches()} initialDeals={listDeals("active")} live={ebayEnabled()} />;
}

export default async function DealsPage() {
  const { user } = await pageUser();
  return runAs(user, () => DealsPageInner());
}
