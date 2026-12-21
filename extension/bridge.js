// Vintify pages only: lets the Search page ask this extension to look a search up on Vinted.
// The page can only send a search phrase and a max price; the extension decides what to open.
(() => {
  const TYPES = { hello: "instantStatus", enable: "instantEnable", search: "instantSearch" };
  const post = (msg) => window.postMessage({ from: "vintify-extension", ...msg }, location.origin);
  const ask = (msg) => new Promise((res) => {
    try {
      chrome.runtime.sendMessage(msg, (r) => res(chrome.runtime.lastError || !r ? { ok: false, error: "The Vintify extension didn't answer. Reload this page and try again." } : r));
    } catch { res({ ok: false, error: "The Vintify extension was updated. Reload this page and try again." }); }
  });
  window.addEventListener("message", async (e) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.from !== "vintify-page") return;
    const { id, type, q, max } = e.data;
    if (!Object.hasOwn(TYPES, type)) return;
    post({ id, type, reply: await ask({ type: TYPES[type], q, max }) });
  });
  post({ type: "ready" }); // the page may have asked before this script loaded
})();
