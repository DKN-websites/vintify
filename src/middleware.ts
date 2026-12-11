import { NextResponse, type NextRequest } from "next/server";
import { absUrl } from "@/lib/url";
import { COOKIE, authConfigured, authRequired, verifySession } from "@/lib/session";

/** Public: landing, login, photo files (eBay must fetch them), health, cron, eBay webhook, and the extension API (checks its own key). */
const PUBLIC = [/^\/$/, /^\/login$/, /^\/api\/auth\//, /^\/api\/files\//, /^\/api\/health$/, /^\/api\/jobs$/, /^\/api\/ebay\/account-deletion$/, /^\/api\/ext\//];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname)) || !authRequired()) return NextResponse.next();

  if (!authConfigured()) {
    return new NextResponse("Vintify is not set up yet: set the VINTIFY_PASSWORD environment variable and redeploy.", { status: 503 });
  }
  if (await verifySession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  return NextResponse.redirect(absUrl(req, `/login?next=${encodeURIComponent(pathname + search)}`));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
