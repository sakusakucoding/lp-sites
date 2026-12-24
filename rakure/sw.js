// 電波がなくても開けるようにする。つながるときは新しいファイルを優先し、2秒待っても来なければ保存分を使う。
const CACHE = 'rakure-v3', FONTS = 'rakure-fonts';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'core.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('rakure-') && k !== CACHE && k !== FONTS).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(e.request.url)) {
    e.respondWith((async () => {
      const box = await caches.open(FONTS), hit = await box.match(e.request.url);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) await box.put(e.request.url, r.clone());
      return r;
    })());
    return;
  }
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const net = fetch(e.request).then(async (r) => {
    if (r.ok) { const copy = r.clone(); await (await caches.open(CACHE)).put(e.request, copy); }
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreSearch: true });
    if (!hit) return net;
    const slow = new Promise((ok) => setTimeout(() => ok(hit), 2000));
    return Promise.race([net.catch(() => hit), slow]);
  })());
});
