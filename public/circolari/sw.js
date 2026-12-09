const CACHE = 'circolari-v4';
const FILES = ['/circolari/style.css','/circolari/script.js','/circolari/manifest.webmanifest','/circolari/icon-192.png','/circolari/icon-512.png','/circolari/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).catch(()=>{})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.pathname.startsWith('/api/')) return;
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok && url.pathname.startsWith('/circolari/')) { const c = res.clone(); caches.open(CACHE).then(cache=>cache.put(req,c)).catch(()=>{}); }
    return res;
  }).catch(()=>caches.match('/circolari/style.css'))));
});
