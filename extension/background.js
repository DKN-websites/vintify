// Vintify extension service worker: the only part that talks to your Vintify server.
// It answers the page you're on, and, only if you switch auto-search on, checks your saved deal
// searches every ~30 minutes by opening them one at a time in a background tab of your own browser.
// Instant search (also off until you switch it on) does the same once, when you search on Vintify.
importScripts("mypage.js"); // the Selling watcher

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

// ======================================================================
// Auto-search: every ~30 minutes, open each saved search in a background tab, let the page
// load and scroll for about 30 seconds, read the listings, close the tab and score them.
// One search at a time, random pauses, a few searches per round. Off until you switch it on.
// ======================================================================
const ALARM = "vintify-auto";
const AUTO_DEFAULTS = { enabled: false, every: 30 };
const MAX_PER_ROUND = 6;          // searches per round; the rest wait for the next round
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const between = (min, max) => min + Math.random() * (max - min);

async function autoSettings() {
  const { auto = {} } = await chrome.storage.local.get("auto");
  return { ...AUTO_DEFAULTS, ...auto };
}
async function autoState(patch) {
  const { autoState: cur = {} } = await chrome.storage.local.get("autoState");
  if (!patch) return cur;
  const next = { ...cur, ...patch };
  await chrome.storage.local.set({ autoState: next });
  return next;
}
async function schedule(firstSoon = false) {
  const s = await autoSettings();
  await chrome.alarms.clear(ALARM);
  if (!s.enabled) return;
  const delayInMinutes = firstSoon ? 1 : s.every;
  chrome.alarms.create(ALARM, { delayInMinutes });
  await autoState({ nextRun: Date.now() + delayInMinutes * 60000 });
}

function waitForLoad(tabId, timeout = 40000) {
  return new Promise((resolve) => {
    const done = (ok) => { clearTimeout(t); chrome.tabs.onUpdated.removeListener(on); resolve(ok); };
    const on = (id, info) => { if (id === tabId && info.status === "complete") done(true); };
    const t = setTimeout(() => done(false), timeout);
    chrome.tabs.onUpdated.addListener(on);
    chrome.tabs.get(tabId).then((tab) => tab.status === "complete" && done(true), () => done(false));
  });
}

// Opens one search in a background tab, waits for it to load, reads it and closes it.
async function readSearch(url) {
  const [win] = await chrome.windows.getAll({ windowTypes: ["normal"] });
  if (!win) return { ok: false, error: "No Chrome window open." };
  const tab = await chrome.tabs.create({ url, active: false, windowId: win.id });
  try {
    await waitForLoad(tab.id);
    await sleep(between(3000, 6000));
    const r = await chrome.tabs.sendMessage(tab.id, { type: "autoread" }).catch((e) => ({ ok: false, error: String(e) }));
    return r || { ok: false, error: "The page didn't answer." };
  } finally {
    // If you clicked into the tab while it was open, leave it for you.
    const now = await chrome.tabs.get(tab.id).catch(() => null);
    if (now && !now.active) await chrome.tabs.remove(tab.id).catch(() => {});
  }
}

let running = false;
async function runAuto({ manual = false } = {}) {
  const s = await autoSettings();
  const prev = await autoState();
  const busy = running || (prev.running && Date.now() - prev.running < 15 * 60000); // a round is still going
  if (busy || (!s.enabled && !manual)) return { ok: false, error: busy ? "Already searching." : "Auto-search is off." };
  running = true;
  // Keeps the service worker awake during a round (Chrome stops idle workers after 30 seconds).
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
  const state = await autoState({ running: Date.now(), lastError: null });
  if (!manual) await schedule();
  try {
    const platforms = ["vinted"]; // Depop is for selling only
    const r = await api({ path: "/api/ext/watches" });
    if (!r.ok) throw new Error(r.data?.error || "Couldn't load your searches.");
    const jobs = r.data.watches.flatMap((w) => platforms.map((p) => ({ w, p })));
    if (!jobs.length) throw new Error("You have no deal searches yet. Add one on Vintify's Deals page.");
    // Carry on from where the last round stopped, so every search gets its turn.
    const start = (state.cursor || 0) % jobs.length;
    const round = [...jobs.slice(start), ...jobs.slice(0, start)].slice(0, MAX_PER_ROUND);
    const found = [];
    for (const [i, { w, p }] of round.entries()) {
      if (i) await sleep(between(15000, 45000));
      if (!manual && !(await autoSettings()).enabled) break; // switched off mid-round
      const page = await readSearch(w.urls[p]);
      if (page.blocked) {
        await chrome.storage.local.set({ auto: { ...(await autoSettings()), enabled: false } });
        await chrome.alarms.clear(ALARM);
        throw new Error("Vinted asked for a check, so auto-search was switched off. Open Vinted yourself for now.");
      }
      if (!page.ok || !page.listings?.length) continue;
      const res = await api({ path: "/api/ext/autoscan", method: "POST", body: { platform: p, watch_id: w.id, listings: page.listings } });
      if (res.ok) found.push(...res.data.deals.map((d) => ({ ...d, site: p === "vinted" ? "Vinted" : "Depop", search: w.name })));
    }
    await autoState({ cursor: (start + round.length) % jobs.length, lastRun: Date.now(), lastSaved: found.length, lastChecked: round.length });
    if (found.length) {
      found.sort((a, b) => b.score - a.score);
      const best = found[0];
      chrome.notifications.create(`vintify-${Date.now()}`, {
        type: "basic", iconUrl: "icons/128.png", priority: 1,
        title: `${found.length} new deal${found.length > 1 ? "s" : ""} found`,
        message: `Best: ${best.title.slice(0, 60)} · £${best.price} on ${best.site}, about £${Math.round(best.profit)} profit.`,
      });
    }
    return { ok: true, saved: found.length, checked: round.length };
  } catch (e) {
    await autoState({ lastRun: Date.now(), lastError: e.message || String(e) });
    return { ok: false, error: e.message || String(e) };
  } finally {
    clearInterval(keepAlive);
    await autoState({ running: null });
    running = false;
  }
}

chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARM) runAuto(); });
chrome.notifications.onClicked.addListener(async (id) => {
  if (!id.startsWith("vintify-")) return;
  const { base } = await config();
  if (base) chrome.tabs.create({ url: `${base}/deals` });
  chrome.notifications.clear(id);
});
// After Chrome restarts or the extension updates, make sure the next round is booked.
const ensureAlarm = async () => { if ((await autoSettings()).enabled && !(await chrome.alarms.get(ALARM))) schedule(); };
chrome.runtime.onStartup.addListener(ensureAlarm);
chrome.runtime.onInstalled.addListener(ensureAlarm);

async function autoSet({ settings }) {
  const before = await autoSettings();
  const next = { ...before, ...settings, every: Math.max(15, Number(settings?.every ?? before.every) || 30) };
  await chrome.storage.local.set({ auto: next });
  await schedule(next.enabled && !before.enabled);
  return { ok: true, settings: next, state: await autoState() };
}
async function autoStatus() {
  return { ok: true, settings: await autoSettings(), state: await autoState(), busy: running };
}
// Starts a round and answers straight away (the popup may close before the round ends).
async function autoRunNow() {
  if (running) return { ok: false, error: "Already searching." };
  runAuto({ manual: true });
  return { ok: true, started: true };
}

// ======================================================================
// Instant search: you type a search on Vintify's Search page, this opens it on Vinted in a
// background tab, reads the first page of results, closes the tab and hands them back.
// One at a time, limited per few minutes. If Vinted asks for a check, it stops and waits.
// ======================================================================
const INSTANT = { cacheMs: 5 * 60000, windowMs: 5 * 60000, perWindow: 10, pauseMs: 15 * 60000 };
const VINTIFY = ["https://vintify.uk", "https://www.vintify.uk"];

// Only your own Vintify site may ask.
async function fromVintify(sender) {
  const origin = sender?.origin || (sender?.url ? new URL(sender.url).origin : "");
  if (VINTIFY.includes(origin)) return true;
  const { base } = await config();
  try { return !!base && new URL(base).origin === origin; } catch { return false; }
}
const instantOn = async () => !!(await chrome.storage.local.get("instant")).instant;
async function instantStatus(_msg, sender) {
  if (!(await fromVintify(sender))) return { ok: false, error: "Open the Vintify extension icon and add this site's address first." };
  return { ok: true, enabled: await instantOn(), version: chrome.runtime.getManifest().version };
}
async function instantEnable(_msg, sender) {
  if (!(await fromVintify(sender))) return { ok: false, error: "Open the Vintify extension icon and add this site's address first." };
  await chrome.storage.local.set({ instant: true });
  return { ok: true, enabled: true };
}

const inFlight = new Map();
let queue = Promise.resolve();
async function instantSearch({ q, max }, sender) {
  if (!(await fromVintify(sender))) return { ok: false, error: "Open the Vintify extension icon and add this site's address first." };
  if (!(await instantOn())) return { ok: false, error: "Instant search is switched off in the extension." };
  const query = String(q ?? "").trim().slice(0, 100);
  if (query.length < 2) return { ok: false, error: "Type at least 2 letters." };
  const price = Number(max) > 0 ? Number(max) : null;
  const url = `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(query)}&order=newest_first${price ? `&price_to=${price}&currency=GBP` : ""}`;
  if (!inFlight.has(url)) {
    const job = queue.then(() => runInstant(url, sender.tab?.windowId));
    queue = job.catch(() => {});
    inFlight.set(url, job);
    job.catch(() => {}).finally(() => inFlight.delete(url));
  }
  return inFlight.get(url);
}

async function runInstant(url, windowId) {
  // Kept in session storage because Chrome stops this worker when it's idle.
  const { instantState = {} } = await chrome.storage.session.get("instantState");
  const now = Date.now();
  const cache = (instantState.cache || []).filter((c) => now - c.at < INSTANT.cacheMs);
  const times = (instantState.times || []).filter((t) => now - t < INSTANT.windowMs);
  const saveState = (patch) => chrome.storage.session.set({ instantState: { cache, times, pausedUntil: 0, ...patch } });
  const hit = cache.find((c) => c.url === url);
  if (hit) return { ok: true, listings: hit.listings };
  if (instantState.pausedUntil > now) return { ok: false, error: `Vinted asked for a check, so instant search is paused for ${Math.ceil((instantState.pausedUntil - now) / 60000)} more min. Open Vinted yourself for now.` };
  if (times.length >= INSTANT.perWindow) return { ok: false, error: "That's a lot of Vinted searches. Wait a few minutes and try again." };
  times.push(now);
  await saveState();

  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
  let tab;
  try {
    tab = await chrome.tabs.create({ url, active: false, ...(windowId != null ? { windowId } : {}) });
    const r = await quickRead(tab.id);
    if (r.blocked) {
      await saveState({ pausedUntil: Date.now() + INSTANT.pauseMs });
      return { ok: false, error: "Vinted wants to check you're a person. Open Vinted yourself, then try again in 15 minutes." };
    }
    if (!r.ok) return r;
    if (r.listings.length) cache.push({ url, at: Date.now(), listings: r.listings });
    if (cache.length > 10) cache.shift();
    await saveState();
    return { ok: true, listings: r.listings };
  } finally {
    clearInterval(keepAlive);
    // If you clicked into the tab while it was open, leave it for you.
    const t = tab && (await chrome.tabs.get(tab.id).catch(() => null));
    if (t && !t.active) await chrome.tabs.remove(t.id).catch(() => {});
  }
}

// The page's script loads part-way through, so keep asking until it answers.
async function quickRead(tabId) {
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    await sleep(400);
    const r = await chrome.tabs.sendMessage(tabId, { type: "quickread" }).catch(() => null);
    if (r) return r;
    if (!(await chrome.tabs.get(tabId).catch(() => null))) return { ok: false, error: "The Vinted tab was closed before it finished." };
  }
  return { ok: false, error: "Vinted took too long to load. Try again, or open it on Vinted." };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const handler = { api, image, check, autoSet, autoStatus, autoRunNow, instantStatus, instantEnable, instantSearch, myPageSave, watchSet, watchStatus }[msg?.type];
  if (!handler) return false;
  handler(msg, sender).then(reply, (e) => reply({ ok: false, data: { error: String(e) }, error: String(e) }));
  return true; // async reply
});
