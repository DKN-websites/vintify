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

/** The first web address in some text, such as the message a Share button makes. Null if there isn't one. */
export function findUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"']+/i)?.[0] ?? text.trim().match(/^(?:[\w-]+\.)+[a-z]{2,}\/\S*$/i)?.[0];
  try {
    return m ? new URL(/^https?:/i.test(m) ? m : `https://${m}`).href : null;
  } catch {
    return null;
  }
}

const SITE_HOST = {
  vinted: /(^|\.)vinted\.[a-z.]+$/,
  ebay: /(^|\.)ebay\.[a-z.]+$/,             // ebay.us is what the app's Share button gives
  depop: /(^|\.)depop\.(com|app\.link)$/,
};
/** The link to a listing on one site, from whatever was pasted. Null if it isn't that site's. */
export function siteLink(text: string, site: keyof typeof SITE_HOST): string | null {
  const url = findUrl(text);
  return url && SITE_HOST[site].test(new URL(url).hostname) ? url : null;
}
