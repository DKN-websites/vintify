import { listDeals, listWatches } from "@/lib/deals";
import { ebayEnabled } from "@/lib/pricing";
import DealsView from "./DealsView";

export const metadata = { title: "Deal finder" };

export default function DealsPage() {
  return <DealsView initialWatches={listWatches()} initialDeals={listDeals("active")} live={ebayEnabled()} />;
}
