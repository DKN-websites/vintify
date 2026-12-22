import { watchesForAutoSearch } from "@/lib/extension";
import { needsPro } from "@/lib/allowance";
import { withExt } from "../_shared";

export const runtime = "nodejs";
export const GET = withExt(async (_req, _ctx, _user, plan) => needsPro(plan, "Auto-search") ?? Response.json({ watches: watchesForAutoSearch() }));
