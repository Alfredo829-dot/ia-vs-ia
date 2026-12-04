const CACHE = "iaia-v1";
const CORE = ["./", "index.html", "css/app.css", "js/keys.js", "js/filtro.js", "js/modelos.js", "js/juez.js", "js/arena.js", "js/app.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Red primero (siempre lo último), caché si no hay internet. Las APIs de IA nunca se cachean.
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  e.respondWith(fetch(req, { cache: "no-cache" }).then((r) => { if (r && r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)).catch(() => {}); } return r; }).catch(() => caches.match(req, { ignoreSearch: true }).then((h) => h || caches.match("index.html"))));
});
