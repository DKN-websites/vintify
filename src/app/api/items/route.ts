import { NextResponse } from "next/server";
import { createItem, listItems } from "@/lib/items";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(listItems());
}

export async function POST(req: Request) {
  const form = await req.formData();
  const files = form.getAll("photos").filter((f): f is File => f instanceof File);
  if (!files.length) return NextResponse.json({ error: "Upload at least one photo." }, { status: 400 });
  try {
    return NextResponse.json(await createItem(files));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
