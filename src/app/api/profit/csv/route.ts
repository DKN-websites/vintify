import { withUser } from "@/lib/auth";
import { profitCsv } from "@/lib/profit";
import { ukDate } from "@/lib/profit-dates";

export const runtime = "nodejs";

/** Everything on the Profit page as a spreadsheet file. */
export const GET = withUser(() => new Response(profitCsv(), {
  headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="vintify-profit-${ukDate(new Date())}.csv"`, "Cache-Control": "no-store" },
}));
