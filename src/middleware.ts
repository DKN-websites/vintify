import { NextResponse, type NextRequest } from "next/server";
import { absUrl } from "@/lib/url";
import { COOKIE, sessionConfigured, verifySession } from "@/lib/session";

/**
 * Public: landing, sign in/up, legal pages, photo files (eBay must fetch them), health, cron,
 * webhooks (eBay, Stripe) and the extension API (which checks its own key).
 * Photo uploads skip this file altogether: Next.js cuts a request off at 10 MB when it passes through middleware.
 * Those routes check the user themselves (withUser and withExt).
 * Everything else needs a signed-in user; plan checks happen in the pages and API routes.
 */
const PUBLIC = [
  /^\/$/, /^\/login$/, /^\/signup$/, /^\/terms$/, /^\/privacy$/, /^\/forgot$/, /^\/reset$/, /^\/robots\.txt$/, /^\/sitemap\.xml$/,
  /^\/api\/auth\//, /^\/api\/files\//, /^\/api\/health$/, /^\/api\/jobs$/,
  /^\/api\/ebay\/account-deletion$/, /^\/manifest\.webmanifest$/, /^\/sw\.js$/, /^\/api\/ext\//, /^\/api\/stripe\/webhook$/,
];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();

  if (!sessionConfigured()) {
    return new NextResponse("Vintify is not set up yet: set the SESSION_SECRET environment variable and redeploy.", { status: 503 });
  }
  if (await verifySession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  return NextResponse.redirect(absUrl(req, `/login?next=${encodeURIComponent(pathname + search)}`));
}

export const config = {
  matcher: ["/((?!api/items$|api/check$|api/ext/check$|share-target$|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
