// Selling watcher: keeps Vintify's Selling page up to date with your own Vinted and Depop pages.
// Loaded by background.js. Off until you switch it on in the popup, because it opens your page
// automatically in a background tab, which both sites' rules don't allow. It opens only the page you
// added yourself, every 30 minutes (or 1 or 3 hours, your choice) while Chrome is open. If your page
// doesn't show views, it also opens one of your own listings each time to read them. If a site asks
// for a check, it stops until you switch it on again.
const MYPAGE_ALARM = "vintify-mypage";
const MYPAGE_EVERY = [30, 60, 180]; // minutes

async function myPages() {
  const { myPages: pages = {}, watchPages = false, watchState = {}, watchEvery } = await chrome.storage.local.get(["myPages", "watchPages", "watchState", "watchEvery"]);
  // Anyone who switched this on before the choice existed agreed to every 3 hours, so they stay on that.
  const every = MYPAGE_EVERY.includes(watchEvery) ? watchEvery : watchPages ? 180 : 30;
  return { pages, on: watchPages, state: watchState, every };
}
const saveWatch = async (patch) => chrome.storage.local.set({ watchState: { ...(await myPages()).state, ...patch } });

/** Sends what was read from your page to Vintify, and shows a Chrome alert for anything that looks sold. */
async function sendMyPage(platform, url, read) {
  const r = await api({ path: "/api/ext/my-page", method: "POST", body: { platform, url, complete: !!read.complete, listings: read.listings } });
  if (r.ok && r.data.found?.length) {
    const [first] = r.data.found, n = r.data.found.length, site = platform === "vinted" ? "Vinted" : "Depop";
    chrome.notifications.create(`vsale-${Date.now()}`, {
      type: "basic", iconUrl: "icons/128.png", priority: 2,
      title: n > 1 ? `${n} items may have sold on ${site}` : first.kind === "sold" ? `Sold on ${site}` : `Did this sell on ${site}?`,
      message: `${first.title.slice(0, 80)}${n > 1 ? ` and ${n - 1} more` : ""}. Click to confirm in Vintify.`,
    });
  }
  return r;
}

// You pressed "Add my page to Selling" on your own page.
async function myPageSave({ platform, url, read }) {
  const r = await sendMyPage(platform, url, read);
  if (r.ok) {
    const { pages } = await myPages();
    await chrome.storage.local.set({ myPages: { ...pages, [platform]: url } });
  }
  return r;
}

let watching = false;
async function runWatch() {
  if (watching) return { ok: false, error: "Already checking." };
  watching = true;
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
  try {
    const { pages } = await myPages();
    let error = null;
    for (const [platform, url] of Object.entries(pages)) {
      if (!(await myPages()).on) break; // switched off part-way through
      const read = await readTab(url, "mypageread");
      if (read.blocked) { error = await stopWatch(platform); break; }
      if (!read.ok || !read.listings?.length) { error = read.error || "Couldn't see any listings on your page."; continue; }
      const r = await sendMyPage(platform, url, read);
      if (!r.ok) { error = r.data?.error || "Couldn't reach Vintify."; continue; }
      if ((await readOneListing(platform, read.listings)).blocked) { error = await stopWatch(platform); break; }
    }
    await saveWatch({ lastRun: Date.now(), error });
    return { ok: !error, error };
  } catch (e) {
    await saveWatch({ lastRun: Date.now(), error: e.message || String(e) });
    return { ok: false, error: String(e) };
  } finally {
    clearInterval(keepAlive);
    watching = false;
  }
}

async function stopWatch(platform) {
  await watchSet({ on: false });
  return `${platform === "vinted" ? "Vinted" : "Depop"} asked for a check, so this was switched off. Update your page by hand for now.`;
}

// When the page doesn't show views, opens one listing (whichever was read longest ago) to get them.
// If a site doesn't show views on listings either, it stops trying for a day.
async function readOneListing(platform, listings) {
  const live = listings.filter((l) => !l.sold);
  if (!live.length || live.some((l) => l.views != null)) return {};
  const { watchViews = {} } = await chrome.storage.local.get("watchViews");
  const mine = watchViews[platform] || { read: {}, misses: 0, skipUntil: 0 };
  if (mine.skipUntil > Date.now() || !(await myPages()).on) return {};
  const next = live.reduce((a, b) => ((mine.read[b.id] || 0) < (mine.read[a.id] || 0) ? b : a));
  const s = await readTab(next.url, "statsread");
  if (s.blocked) return s;
  const got = s.ok && s.views != null;
  const read = Object.fromEntries(live.filter((l) => mine.read[l.id]).map((l) => [l.id, mine.read[l.id]])); // forget listings that are gone
  read[next.id] = Date.now();
  const misses = got ? 0 : mine.misses + 1;
  await chrome.storage.local.set({ watchViews: { ...watchViews, [platform]: { read, misses: misses >= 3 ? 0 : misses, skipUntil: misses >= 3 ? Date.now() + 24 * 3600000 : 0 } } });
  if (got) await api({ path: "/api/ext/stats", method: "POST", body: { platform, url: next.url, views: s.views, likes: s.likes } });
  return {};
}

// Opens one page in a background tab, asks the page's script to read it, and closes the tab.
async function readTab(url, type) {
  const [win] = await chrome.windows.getAll({ windowTypes: ["normal"] });
  if (!win) return { ok: false, error: "No Chrome window open." };
  const tab = await chrome.tabs.create({ url, active: false, windowId: win.id });
  try {
    await waitForLoad(tab.id);
    return (await chrome.tabs.sendMessage(tab.id, { type }).catch((e) => ({ ok: false, error: String(e) }))) || { ok: false, error: "The page didn't answer." };
  } finally {
    const now = await chrome.tabs.get(tab.id).catch(() => null);
    if (now && !now.active) await chrome.tabs.remove(tab.id).catch(() => {}); // if you clicked into it, it's yours
  }
}

async function watchSet({ on, every }) {
  const { pages, every: current } = await myPages();
  if (on && !Object.keys(pages).length) return { ok: false, error: "First open your own Vinted or Depop page, click the green Vintify button and choose Add my page to Selling." };
  const minutes = MYPAGE_EVERY.includes(every) ? every : current;
  await chrome.storage.local.set({ watchPages: !!on, watchEvery: minutes });
  await chrome.alarms.clear(MYPAGE_ALARM);
  if (on) {
    chrome.alarms.create(MYPAGE_ALARM, { delayInMinutes: minutes, periodInMinutes: minutes });
    await saveWatch({ error: null });
  }
  return watchStatus();
}
async function watchStatus() {
  const { pages, on, state, every } = await myPages();
  return { ok: true, on, every, sites: Object.keys(pages), state, busy: watching };
}

chrome.alarms.onAlarm.addListener(async (a) => { if (a.name === MYPAGE_ALARM && (await myPages()).on) runWatch(); });
chrome.notifications.onClicked.addListener(async (id) => {
  if (!id.startsWith("vsale-")) return;
  const { base } = await config();
  if (base) chrome.tabs.create({ url: `${base}/selling` });
  chrome.notifications.clear(id);
});
const ensureWatch = async () => {
  const { on, every } = await myPages();
  if (on && !(await chrome.alarms.get(MYPAGE_ALARM))) chrome.alarms.create(MYPAGE_ALARM, { delayInMinutes: 5, periodInMinutes: every });
};
chrome.runtime.onStartup.addListener(ensureWatch);
chrome.runtime.onInstalled.addListener(ensureWatch);
