import { NextResponse } from "next/server";
import { identifyItem } from "@/lib/ai";
import { getItem, photoPaths, updateItem } from "@/lib/items";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const item = getItem((await params).id);
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    // Identify from the original photos so colour and flaws are judged on the unedited images
    const attributes = await identifyItem(photoPaths(item, "original"));
    return NextResponse.json(updateItem(item.id, { attributes }));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
