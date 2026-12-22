import { pageUser } from "@/lib/auth";
import { ProOnly } from "@/components/ProOnly";
import NewItem from "./NewItem";

export const metadata = { title: "New item" };

export default async function NewItemPage() {
  const { plan } = await pageUser();
  if (!plan.items) return <ProOnly title="List items with Pro" body="Add a few photos and Vintify works out the price, tidies the photos and writes the listing for Vinted, eBay and Depop." />;
  return <NewItem />;
}
