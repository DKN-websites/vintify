// Vintify service worker. Its only job: receive things shared to Vintify from other apps (Android "Share"),
// keep them for a moment, and open the Fakeometer with them. It does not cache pages or work offline.
const SHARE_CACHE = "vintify-share";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.pathname !== "/share-target") return;
  event.respondWith((async () => {
    const form = await event.request.formData();
    const cache = await caches.open(SHARE_CACHE);
    for (const k of await cache.keys()) await cache.delete(k);
    const files = form.getAll("photos").filter((f) => f && typeof f !== "string").slice(0, 8);
    for (let i = 0; i < files.length; i++) {
      await cache.put(`/shared/photo-${i}`, new Response(files[i], { headers: { "content-type": files[i].type || "image/jpeg", "x-name": encodeURIComponent(files[i].name || `photo-${i}.jpg`) } }));
    }
    // Apps put the link in different fields: find the first http(s) URL anywhere in what was shared.
    const raw = [form.get("url"), form.get("text"), form.get("title")].filter(Boolean).join(" ");
    const link = (raw.match(/https?:\/\/\S+/) || [""])[0];
    await cache.put("/shared/meta", new Response(JSON.stringify({ count: files.length, link, at: Date.now() }), { headers: { "content-type": "application/json" } }));
    return Response.redirect("/check?shared=1", 303);
  })());
});
