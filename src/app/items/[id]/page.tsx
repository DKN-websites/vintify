import { notFound } from "next/navigation";
import { getItem } from "@/lib/items";
import ItemView from "./ItemView";

export const dynamic = "force-dynamic";

export default async function ItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ auto?: string }> }) {
  const item = getItem((await params).id);
  if (!item) notFound();
  return <ItemView initial={item} auto={(await searchParams).auto === "1"} />;
}
