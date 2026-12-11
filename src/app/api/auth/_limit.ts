const attempts = new Map<string, { n: number; until: number }>();
const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

/** Simple per-IP brake: 5 failures locks that IP out for 5 minutes. */
export function limited(req: Request) {
  const a = attempts.get(ipOf(req));
  return !!a && a.until > Date.now();
}
export function failed(req: Request) {
  const ip = ipOf(req);
  const n = (attempts.get(ip)?.n ?? 0) + 1;
  attempts.set(ip, { n, until: n >= 5 ? Date.now() + 5 * 60_000 : 0 });
}
export const succeeded = (req: Request) => attempts.delete(ipOf(req));
