import { absUrl } from "@/lib/url";

/** Fallback for "Share → Vintify" when the service worker isn't running yet: keep the link, open the Fakeometer. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const raw = [form?.get("url"), form?.get("text"), form?.get("title")].filter((v) => typeof v === "string").join(" ");
  const link = raw.match(/https?:\/\/\S+/)?.[0] ?? "";
  return Response.redirect(absUrl(req, `/check${link ? `?url=${encodeURIComponent(link)}` : ""}`), 303);
}
