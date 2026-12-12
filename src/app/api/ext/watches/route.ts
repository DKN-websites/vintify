import { watchesForAutoSearch } from "@/lib/extension";
import { withExt } from "../_shared";

export const runtime = "nodejs";
export const GET = withExt(async () => Response.json({ watches: watchesForAutoSearch() }));
