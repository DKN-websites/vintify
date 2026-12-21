const $ = (id) => document.getElementById(id);
const status = (text, ok) => { $("status").textContent = text; $("status").className = ok ? "ok" : "bad"; };

chrome.storage.local.get(["base", "key"]).then(({ base = "https://vintify.uk", key = "" }) => {
  $("base").value = base;
  $("key").value = key;
  if (key) test();
});

async function test() {
  const r = await chrome.runtime.sendMessage({ type: "api", path: "/api/ext/me" });
  if (r?.ok) status(`Connected. ${r.data.unsold} unsold item${r.data.unsold === 1 ? "" : "s"} in Vintify.`, true);
  else status(r?.data?.error || "Couldn't connect.", false);
}

$("save").addEventListener("click", async () => {
  let base = $("base").value.trim().replace(/\/$/, "");
  if (base && !/^https?:\/\//.test(base)) base = `https://${base}`;
  const key = $("key").value.trim();
  if (!base || !key) return status("Add both the address and the key.", false);
  let origin;
  try { origin = new URL(base).origin; } catch { return status("That address doesn't look right.", false); }
  // Ask Chrome for access to the user's own Vintify site if it isn't one of the defaults.
  const granted = await chrome.permissions.contains({ origins: [`${origin}/*`] }) || await chrome.permissions.request({ origins: [`${origin}/*`] });
  if (!granted) return status("Chrome needs permission to reach your Vintify site.", false);
  $("save").disabled = true;
  await chrome.storage.local.set({ base, key });
  status("Testing…", true);
  await test();
  $("save").disabled = false;
});

// ---------- instant search ----------
chrome.storage.local.get("instant").then(({ instant }) => { $("instantOn").checked = !!instant; });
$("instantOn").addEventListener("change", () => chrome.storage.local.set({ instant: $("instantOn").checked }));

// ---------- auto-search ----------
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
const until = (t) => { const m = Math.max(1, Math.round((t - Date.now()) / 60000)); return `in about ${m} min`; };
async function showAuto() {
  const r = await chrome.runtime.sendMessage({ type: "autoStatus" });
  if (!r?.ok) return;
  const { settings: s, state: st, busy } = r;
  $("autoOn").checked = s.enabled; $("autoVinted").checked = s.vinted; $("autoDepop").checked = s.depop;
  const bits = [];
  if (busy || st.running) bits.push("Searching now…");
  else if (st.lastError) bits.push(`Last try: ${st.lastError}`);
  else if (st.lastRun) bits.push(`Last checked ${st.lastChecked ?? 0} search${st.lastChecked === 1 ? "" : "es"} ${ago(st.lastRun)}: ${st.lastSaved ? `${st.lastSaved} new deal${st.lastSaved > 1 ? "s" : ""} saved` : "no new deals"}.`);
  if (s.enabled && st.nextRun && !(busy || st.running)) bits.push(`Next ${until(st.nextRun)}.`);
  if (!s.enabled) bits.push("Off.");
  $("autoInfo").textContent = bits.join(" ");
  $("runNow").disabled = !!(busy || st.running);
}
const saveAuto = async () => {
  await chrome.runtime.sendMessage({ type: "autoSet", settings: { enabled: $("autoOn").checked, vinted: $("autoVinted").checked, depop: $("autoDepop").checked } });
  showAuto();
};
["autoOn", "autoVinted", "autoDepop"].forEach((id) => $(id).addEventListener("change", saveAuto));
$("runNow").addEventListener("click", async () => {
  const r = await chrome.runtime.sendMessage({ type: "autoRunNow" });
  if (!r?.ok) $("autoInfo").textContent = r?.error || "Couldn't start.";
  setTimeout(showAuto, 500);
});
showAuto();
setInterval(showAuto, 5000);

// ---------- watch my pages ----------
async function showWatch(r) {
  r = r || (await chrome.runtime.sendMessage({ type: "watchStatus" }));
  if (!r) return;
  if (!r.ok) { $("watchOn").checked = false; $("watchInfo").textContent = r.error; return; }
  $("watchOn").checked = r.on;
  const sites = r.sites.map((s) => (s === "vinted" ? "Vinted" : "Depop")).join(" and ");
  $("watchInfo").textContent = [
    r.state.error || (r.state.lastRun ? `Last checked ${ago(r.state.lastRun)}.` : ""),
    r.on ? `On for ${sites}, while Chrome is open.` : sites ? "Off." : "Off. Add your page first: open it and click the green Vintify button.",
  ].filter(Boolean).join(" ");
}
$("watchOn").addEventListener("change", async () => showWatch(await chrome.runtime.sendMessage({ type: "watchSet", on: $("watchOn").checked })));
showWatch();
