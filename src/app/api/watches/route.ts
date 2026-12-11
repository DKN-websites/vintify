import { NextResponse } from "next/server";
import { createWatch, listWatches, scanWatch } from "@/lib/deals";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(listWatches());
}

export async function POST(req: Request) {
  const b = await req.json();
  const query = String(b.query ?? "").trim();
  if (query.length < 3) return NextResponse.json({ error: "Enter a search of at least 3 characters." }, { status: 400 });
  const w = createWatch({
    query, name: b.name ? String(b.name) : undefined,
    max_price: b.max_price ? Number(b.max_price) : null,
    min_profit: b.min_profit !== undefined && b.min_profit !== "" ? Number(b.min_profit) : 8,
    include_misspellings: b.include_misspellings !== false,
  });
  const scan = await scanWatch(w).catch((e) => ({ found: 0, notes: [(e as Error).message] }));
  return NextResponse.json({ watch: w, ...scan });
}
