import { pageUser, runAs } from "@/lib/auth";
import { getBoard } from "@/lib/selling-board";
import SellingView from "./SellingView";

export const metadata = { title: "Selling" };

export default async function Selling() {
  const { user } = await pageUser();
  return <SellingView board={runAs(user, () => getBoard())} />;
}
