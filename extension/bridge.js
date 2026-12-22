// Vintify pages only: lets the Search page tell this extension that you're opening a search on Vinted,
// and hands the results back. The page can only send a search phrase; it can't make anything open.
(() => {
  const TYPES = { hello: "visitStatus", visit: "visitStart" };
  const post = (msg) => window.postMessage({ from: "vintify-extension", ...msg }, location.origin);
  const ask = (msg) => new Promise((res) => {
    try {
      chrome.runtime.sendMessage(msg, (r) => res(chrome.runtime.lastError || !r ? { ok: false, error: "The Vintify extension didn't answer. Reload this page and try again." } : r));
    } catch { res({ ok: false, error: "The Vintify extension was updated. Reload this page and try again." }); }
  });
  window.addEventListener("message", async (e) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.from !== "vintify-page") return;
    const { id, type, q } = e.data;
    if (!Object.hasOwn(TYPES, type)) return;
    post({ id, type, reply: await ask({ type: TYPES[type], id, q }) });
  });
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg?.type !== "visitResult") return false;
    post({ id: msg.id, type: "result", reply: msg.reply });
    reply(true);
    return false;
  });
  post({ type: "ready" }); // the page may have asked before this script loaded
})();
