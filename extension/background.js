// Vintify extension service worker: the only part that talks to your Vintify server.
// It answers the page you're on, and, only if you switch auto-search on, checks your saved deal
// searches every ~30 minutes by opening them one at a time in a background tab of your own browser.
// When you press "Search Vinted" on Vintify, you open Vinted yourself; this only reads that page.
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
// Vintify tabs that were already open notice a new install or update without being refreshed.
chrome.runtime.onInstalled.addListener(async () => {
  const { base } = await config();
  const urls = [...new Set([...VINTIFY, ...(base ? [base] : [])])].map((b) => `${new URL(b).origin}/*`);
  for (const t of await chrome.tabs.query({ url: urls }).catch(() => []))
    chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["bridge.js"] }).catch(() => {});
});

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
// Search Vinted: you press the button on Vintify's Search page, which is an ordinary link, so your
// click opens Vinted. The page you opened is read once, the results go back to the Vintify tab you
// came from, and you're taken back there. This never opens a Vinted page itself. If Vinted shows a
// check, it stops and leaves you on Vinted.
// ======================================================================
const VISIT_MS = 60000; // how long after the press the page may still be read
const VINTIFY = ["https://vintify.uk", "https://www.vintify.uk"];
const NOT_YOURS = { ok: false, error: "Open the Vintify extension icon and add this site's address first." };

// Only your own Vintify site may ask.
async function fromVintify(sender) {
  const origin = sender?.origin || (sender?.url ? new URL(sender.url).origin : "");
  if (VINTIFY.includes(origin)) return true;
  const { base } = await config();
  try { return !!base && new URL(base).origin === origin; } catch { return false; }
}
async function visitStatus(_msg, sender) {
  return (await fromVintify(sender)) ? { ok: true, visit: true, version: chrome.runtime.getManifest().version } : NOT_YOURS;
}

// Kept in session storage because Chrome stops this worker when it's idle.
async function visits() {
  const { visits: v = [] } = await chrome.storage.session.get("visits");
  return v.filter((x) => Date.now() - x.at < VISIT_MS);
}
const phrase = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

async function visitStart({ id, q }, sender) {
  if (!(await fromVintify(sender)) || !sender.tab) return NOT_YOURS;
  const query = phrase(q).slice(0, 100);
  if (query.length < 2 || typeof id !== "string" || id.length > 40) return { ok: false, error: "Type at least 2 letters." };
  // A new press replaces an older one from the same tab.
  const others = (await visits()).filter((x) => x.vintifyTab !== sender.tab.id).slice(-4);
  await chrome.storage.session.set({ visits: [...others, { id, query, at: Date.now(), vintifyTab: sender.tab.id }] });
  return { ok: true };
}

// A Vinted page has loaded: is it the search you just pressed the button for? Each press reads one page.
async function visitCheck(_msg, sender) {
  const u = new URL(sender.url);
  if (!sender.tab || u.hostname !== "www.vinted.co.uk" || !u.pathname.startsWith("/catalog")) return { ok: true, id: null };
  const all = await visits();
  const mine = all.find((x) => !x.vintedTab && x.query === phrase(u.searchParams.get("search_text")));
  if (!mine) return { ok: true, id: null };
  mine.vintedTab = sender.tab.id;
  await chrome.storage.session.set({ visits: all });
  return { ok: true, id: mine.id };
}

async function visitDone({ id, result }, sender) {
  const all = await visits();
  const v = all.find((x) => x.id === id && x.vintedTab === sender.tab?.id);
  if (!v) return { ok: false };
  await chrome.storage.session.set({ visits: all.filter((x) => x !== v) });
  const reply = result?.blocked ? { ok: false, error: "Vinted wants to check you're a person, so Vintify stopped. Have a look at the Vinted tab, and leave it a while before you search there again." }
    : result?.ok ? { ok: true, listings: result.listings } : { ok: false, error: "Vintify couldn't read that Vinted page. Your results are still open in the Vinted tab." };
  const told = await chrome.tabs.sendMessage(v.vintifyTab, { type: "visitResult", id, reply }).then(() => true, () => false);
  if (!told) return { ok: false, gone: true };       // the Vintify tab was closed or reloaded
  if (!reply.ok) return { ok: false };               // stay on Vinted so you can see why
  const back = await chrome.tabs.update(v.vintifyTab, { active: true }).catch(() => null);
  if (back) {
    await chrome.windows.update(back.windowId, { focused: true }).catch(() => {});
    await chrome.tabs.remove(v.vintedTab).catch(() => {});
  }
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const handler = { api, image, check, autoSet, autoStatus, autoRunNow, visitStatus, visitStart, visitCheck, visitDone, myPageSave, watchSet, watchStatus }[msg?.type];
  if (!handler) return false;
  handler(msg, sender).then(reply, (e) => reply({ ok: false, data: { error: String(e) }, error: String(e) }));
  return true; // async reply
});
