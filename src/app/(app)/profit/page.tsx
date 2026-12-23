import { pageUser, runAs } from "@/lib/auth";
import { listProfit } from "@/lib/profit";
import { ukDate } from "@/lib/profit-dates";
import ProfitView from "./ProfitView";

export const metadata = { title: "Profit" };

export default async function Profit() {
  const { user } = await pageUser();
  return <ProfitView rows={runAs(user, () => listProfit())} today={ukDate(new Date())} />;
}
