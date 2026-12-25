/* حسابات ضمان — يشتغل من غير نت */
const CACHE = 'daman-hesabat-v17';
const FILES = ['./', './index.html', './styles.css', './app.js', './manifest.webmanifest',
  './logo-daman.png', './icon-192.png', './icon-512.png',
  './icon-maskable-192.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(FILES.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function offlinePage() {
  return new Response(
    '<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>ضمان</title>' +
    '<body style="font-family:system-ui,Tahoma,Arial;padding:28px;text-align:center;background:#0f2340;color:#fff">' +
    '<h2 style="color:#ff8c2b">مفيش نت</h2>' +
    '<p>افتح البرنامج والنت شغال مرة واحدة، وبعد كده هيفتح من غير نت.</p>' +
    '<p><button onclick="location.reload()" style="padding:12px 22px;border:0;border-radius:12px;background:#f07010;color:#fff;font-size:16px">جرب تاني</button></p>' +
    '</body></html>',
    { headers: { 'Content-Type': 'text/html;charset=utf-8' } }
  );
}

async function handleNavigate(req) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch (_) { } }, 4000);
    const resp = await fetch(req, { signal: ctrl.signal });
    clearTimeout(timer);
    if (resp && resp.ok) {
      const copy = resp.clone();
      caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => { });
      return resp;
    }
    throw new Error('bad');
  } catch (err) {
    const c = await caches.open(CACHE);
    return (await c.match('./index.html')) || (await c.match('./')) || (await c.match(req)) || offlinePage();
  }
}

async function handleAsset(req) {
  const c = await caches.open(CACHE);
  let key = req.url;
  try { const u = new URL(req.url); key = u.origin + u.pathname; } catch (_) { }
  const hit = await c.match(key);
  if (hit) return hit;
  try {
    const resp = await fetch(req);
    if (resp && resp.ok && resp.type === 'basic') c.put(key, resp.clone()).catch(() => { });
    return resp;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'offline' });
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let u;
  try { u = new URL(req.url); } catch (_) { return; }
  if (u.origin !== location.origin) return;
  if (req.mode === 'navigate') { e.respondWith(handleNavigate(req)); return; }
  e.respondWith(handleAsset(req));
});
