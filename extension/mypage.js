// Selling watcher: keeps Vintify's Selling page up to date with your own Vinted and Depop pages.
// Loaded by background.js. Off until you switch it on in the popup, because it opens your page
// automatically in a background tab, which both sites' rules don't allow. It opens only the page you
// added yourself, every 3 hours while Chrome is open. If a site asks for a check, it stops until
// you switch it on again.
const MYPAGE_ALARM = "vintify-mypage";
const MYPAGE_EVERY = 180; // minutes

async function myPages() {
  const { myPages: pages = {}, watchPages = false, watchState = {} } = await chrome.storage.local.get(["myPages", "watchPages", "watchState"]);
  return { pages, on: watchPages, state: watchState };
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
      const read = await readMyPage(url);
      if (read.blocked) {
        await watchSet({ on: false });
        error = `${platform === "vinted" ? "Vinted" : "Depop"} asked for a check, so this was switched off. Update your page by hand for now.`;
        break;
      }
      if (!read.ok || !read.listings?.length) { error = read.error || "Couldn't see any listings on your page."; continue; }
      const r = await sendMyPage(platform, url, read);
      if (!r.ok) error = r.data?.error || "Couldn't reach Vintify.";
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

async function readMyPage(url) {
  const [win] = await chrome.windows.getAll({ windowTypes: ["normal"] });
  if (!win) return { ok: false, error: "No Chrome window open." };
  const tab = await chrome.tabs.create({ url, active: false, windowId: win.id });
  try {
    await waitForLoad(tab.id);
    return (await chrome.tabs.sendMessage(tab.id, { type: "mypageread" }).catch((e) => ({ ok: false, error: String(e) }))) || { ok: false, error: "The page didn't answer." };
  } finally {
    const now = await chrome.tabs.get(tab.id).catch(() => null);
    if (now && !now.active) await chrome.tabs.remove(tab.id).catch(() => {}); // if you clicked into it, it's yours
  }
}

async function watchSet({ on }) {
  const { pages } = await myPages();
  if (on && !Object.keys(pages).length) return { ok: false, error: "First open your own Vinted or Depop page, click the green Vintify button and choose Add my page to Selling." };
  await chrome.storage.local.set({ watchPages: !!on });
  await chrome.alarms.clear(MYPAGE_ALARM);
  if (on) {
    chrome.alarms.create(MYPAGE_ALARM, { delayInMinutes: MYPAGE_EVERY, periodInMinutes: MYPAGE_EVERY });
    await saveWatch({ error: null });
  }
  return watchStatus();
}
async function watchStatus() {
  const { pages, on, state } = await myPages();
  return { ok: true, on, sites: Object.keys(pages), state, busy: watching };
}

chrome.alarms.onAlarm.addListener(async (a) => { if (a.name === MYPAGE_ALARM && (await myPages()).on) runWatch(); });
chrome.notifications.onClicked.addListener(async (id) => {
  if (!id.startsWith("vsale-")) return;
  const { base } = await config();
  if (base) chrome.tabs.create({ url: `${base}/selling` });
  chrome.notifications.clear(id);
});
const ensureWatch = async () => {
  if ((await myPages()).on && !(await chrome.alarms.get(MYPAGE_ALARM))) chrome.alarms.create(MYPAGE_ALARM, { delayInMinutes: 5, periodInMinutes: MYPAGE_EVERY });
};
chrome.runtime.onStartup.addListener(ensureWatch);
chrome.runtime.onInstalled.addListener(ensureWatch);
