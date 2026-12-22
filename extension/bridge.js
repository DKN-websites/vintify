// Vintify pages only: lets the Search page tell this extension that you're opening a search on Vinted,
// and hands the results back. The page can only send a search phrase; it can't make anything open.
(() => {
  if (window.__vintifyBridge?.()) return; // already running on this page
  window.__vintifyBridge = () => !!chrome.runtime?.id;
  const TYPES = { hello: "visitStatus", visit: "visitStart" };
  const post = (msg) => window.postMessage({ from: "vintify-extension", ...msg }, location.origin);
  const ask = (msg) => new Promise((res) => {
    if (!chrome.runtime?.id) return res(null); // this copy was removed or updated: stay quiet and let the new one answer
    try {
      chrome.runtime.sendMessage(msg, (r) => res(chrome.runtime.lastError || !r ? { ok: false, error: "The Vintify extension didn't answer. Reload this page and try again." } : r));
    } catch { res(null); }
  });
  window.addEventListener("message", async (e) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.from !== "vintify-page") return;
    const { id, type, q } = e.data;
    if (!Object.hasOwn(TYPES, type)) return;
    const reply = await ask({ type: TYPES[type], id, q });
    if (reply) post({ id, type, reply });
  });
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg?.type !== "visitResult") return false;
    post({ id: msg.id, type: "result", reply: msg.reply });
    reply(true);
    return false;
  });
  post({ type: "ready" }); // the page may have asked before this script loaded
})();
