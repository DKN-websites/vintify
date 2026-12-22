/**
 * fetch for buttons and forms in the browser. It never throws: a dropped connection, a timeout or a reply that
 * isn't JSON all come back as { ok: false, error }, so a button can always stop spinning and say what happened.
 */
export interface Sent<T> { ok: boolean; status: number; data: T; error: string }

export const OFFLINE = "Couldn't reach Vintify. Check your internet connection and try again.";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function send<T = any>(url: string, init: RequestInit = {}, timeoutMs = 60_000): Promise<Sent<T>> {
  const fail = (status: number, error: string): Sent<T> => ({ ok: false, status, data: {} as T, error });
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: stop.signal });
    const text = await res.text();
    let data: T & { error?: string };
    try { data = JSON.parse(text); } catch { return fail(res.status, res.status === 413 ? "That upload is too big. Try fewer photos." : "Something went wrong. Please try again."); }
    return { ok: res.ok, status: res.status, data, error: res.ok ? "" : data?.error || "Something went wrong. Please try again." };
  } catch {
    return fail(0, stop.signal.aborted ? "That took too long, so we stopped waiting. Check your connection and try again." : OFFLINE);
  } finally {
    clearTimeout(timer);
  }
}

export const jsonBody = (body: unknown, method = "POST"): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
