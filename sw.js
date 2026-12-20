// Gym Log service worker: the app opens from cache instantly, even with no signal.
// Bump VERSION when index.html changes so phones pick up the new build.
const VERSION = "gymlog-v1";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isPage = req.mode === "navigate";
  const key = isPage ? "./index.html" : req;
  // Stale-while-revalidate: answer from cache at once, refresh in the background.
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(key, {ignoreSearch: isPage});
    const net = fetch(req).then(r => {
      if (r && (r.ok || r.type === "opaque") && (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname))) c.put(key, r.clone());
      return r;
    }).catch(() => hit);
    return hit || net;
  }));
});
