/* محاسبة ضمان — يفتح من غير نت */
const CACHE = 'hesabat-daman-v11';
const FILES = ['./', './index.html', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './icon-maskable-192.png', './icon-maskable-512.png',
  './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(FILES.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => null))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 4000);
        const res = await fetch(req, { signal: ctrl.signal, cache: "no-store" });
        clearTimeout(timer);
        if (res && res.ok) {
          const c = await caches.open(CACHE);
          c.put('./index.html', res.clone()).catch(() => {});
          return res;
        }
        throw new Error('bad');
      } catch (_) {
        const hit = await caches.match('./index.html');
        if (hit) return hit;
        return new Response('<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8">' +
          '<body style="font-family:system-ui,Tahoma;padding:28px;text-align:center;background:#0b2a5b;color:#fff">' +
          '<h2 style="color:#f58220">مفيش نت</h2><p>افتح البرنامج والنت شغال مرة واحدة وبعدها هيفتح من غيره.</p></body></html>',
          { headers: { 'Content-Type': 'text/html;charset=utf-8' } });
      }
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).catch(() => hit)));
});
