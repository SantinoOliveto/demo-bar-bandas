// Service worker liviano: la segunda visita carga el 3D (three.js, el escenario, el Worker de texturas) desde la caché.
//  assets/  nombre con hash, no cambian nunca: caché primero.
//  HTML     red primero (siempre lo último publicado); sin red, lo guardado.
//  resto    (renders/, data/, logos): se sirve lo guardado y se actualiza en segundo plano.
// shortcut: los assets de versiones viejas quedan en la caché; si crece mucho, cambiar CACHE para empezar de cero.
const CACHE = 'whiskey-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const keep = (req, res) => {
  if (res.ok && res.type === 'basic') {
    const copy = res.clone(); // antes de devolverla: después la página ya consumió el cuerpo
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => keep(req, res), () => caches.match(req).then((hit) => hit || Response.error())));
    return;
  }
  if (url.pathname.includes('/assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => keep(req, res))));
    return;
  }
  const net = fetch(req).then((res) => keep(req, res));
  e.waitUntil(net.catch(() => {}));
  e.respondWith(caches.match(req).then((hit) => hit || net));
});
