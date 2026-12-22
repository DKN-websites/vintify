import { pageUser, runAs } from "@/lib/auth";
import { notFound } from "next/navigation";
import { getItem } from "@/lib/items";
import ItemView from "./ItemView";

export const dynamic = "force-dynamic";

async function ItemPageInner({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ auto?: string; skipped?: string }> }) {
  const item = getItem((await params).id);
  if (!item) notFound();
  const { auto, skipped } = await searchParams;
  return <ItemView initial={item} auto={auto === "1"} skipped={Number(skipped) || 0} />;
}

export default async function ItemPage(props: Parameters<typeof ItemPageInner>[0]) {
  const { user } = await pageUser();
  return runAs(user, () => ItemPageInner(props));
}
