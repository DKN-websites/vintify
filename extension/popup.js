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
