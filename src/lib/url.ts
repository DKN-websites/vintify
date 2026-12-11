// Absolute URL for redirects. Behind a proxy (Railway, Cloudflare) the request URL can be
// the container's internal address, so prefer APP_URL, then the forwarded host.
export function absUrl(req: Request, path: string): URL {
  const env = process.env.APP_URL?.replace(/\/$/, "");
  if (env) return new URL(path, env);
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host");
  if (host) return new URL(path, `${h.get("x-forwarded-proto") || "http"}://${host}`);
  return new URL(path, req.url);
}
