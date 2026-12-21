// Vintify service worker. Two jobs: show alerts (sales, reminders) sent by Vintify, and receive things shared to Vintify from other apps (Android "Share"),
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

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data.json(); } catch { /* show a plain alert */ }
  event.waitUntil(self.registration.showNotification(d.title || "Vintify", {
    body: d.body || "", icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: d.tag, data: { href: d.href || "/notifications" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.href || "/notifications", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const [win] = await self.clients.matchAll({ type: "window" });
    if (win) { await win.focus(); return win.navigate(url.href).catch(() => self.clients.openWindow(url.href)); }
    return self.clients.openWindow(url.href);
  })());
});
