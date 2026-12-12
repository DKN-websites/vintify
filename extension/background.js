// Vintify extension service worker: the only part that talks to your Vintify server.
// It never opens tabs or visits Vinted/Depop on its own; it only answers the page you're on.

async function config() {
  const { base = "", key = "" } = await chrome.storage.local.get(["base", "key"]);
  return { base: base.replace(/\/$/, ""), key };
}

async function api({ path, method = "GET", body }) {
  const { base, key } = await config();
  if (!base || !key) return { ok: false, status: 0, data: { error: "Open the Vintify extension icon and add your address and key first." } };
  try {
    const res = await fetch(base + path, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({ error: `Vintify replied with ${res.status}.` }));
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: `Can't reach ${base}. Is the address right and the site online?` } };
  }
}

// Photos are fetched here (the extension can read your Vintify site) and handed to the page as data.
async function image({ url }) {
  const { base } = await config();
  if (!url.startsWith(base)) return { ok: false, error: "Photo is not on your Vintify site." };
  const res = await fetch(url);
  if (!res.ok) return { ok: false, error: `Photo download failed (${res.status}).` };
  const blob = await res.blob();
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { ok: true, type: blob.type || "image/jpeg", b64: btoa(bin) };
}

// Fakeometer: download the photos of the listing you're viewing (only image CDN hosts) and send them to Vintify.
const PHOTO_HOSTS = /(^|\.)(vinted\.net|depop\.com)$/;
async function check({ photos, body }) {
  const images = [];
  for (const url of (photos || []).slice(0, 8)) {
    let u; try { u = new URL(url); } catch { continue; }
    if (u.protocol !== "https:" || !PHOTO_HOSTS.test(u.hostname)) continue;
    const res = await fetch(u.href).catch(() => null);
    if (!res || !res.ok) continue;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length > 6 * 1024 * 1024) continue;
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    images.push(btoa(bin));
  }
  if (!images.length) return { ok: false, data: { error: "Couldn't download the listing photos. Reload the page and try again." } };
  const r = await api({ path: "/api/ext/check", method: "POST", body: { ...body, images } });
  if (r.ok && r.data?.id) r.data.reportUrl = `${(await config()).base}/check/${r.data.id}`;
  return r;
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const handler = { api, image, check }[msg?.type];
  if (!handler) return false;
  handler(msg).then(reply, (e) => reply({ ok: false, data: { error: String(e) }, error: String(e) }));
  return true; // async reply
});
