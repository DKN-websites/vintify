import { headers } from "next/headers";

/**
 * Phones are for selling: live deal search is left to computers, where the extension can search
 * Vinted. To bring it back on phones, set PHONE_LIVE_SEARCH=on.
 */
export async function liveSearchHidden() {
  if (/^(1|on|true|yes)$/i.test((process.env.PHONE_LIVE_SEARCH ?? "").trim())) return false;
  return /Mobi/i.test((await headers()).get("user-agent") ?? ""); // phones only, not narrow computer windows
}
