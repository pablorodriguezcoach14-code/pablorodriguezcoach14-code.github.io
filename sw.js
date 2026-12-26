// Service worker: instala la app, la abre sin conexión y recibe avisos.
const APP = 'prc-app-v102', MEDIA = 'prc-media';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(APP);
    await c.addAll(['/', '/manifest.webmanifest', '/icono-64.png', '/icono-192.png', '/icono-180.png', '/icono-512.png']);
    // el código de la app que pide la página, para poder abrirla sin red desde la primera vez
    const html = await (await c.match('/')).text();
    await c.addAll([...new Set(html.match(/\/assets\/[^"']+/g) || [])]);
  })());
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== APP && k !== MEDIA) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // la página: primero la red, sin la copia del navegador (para tener siempre la última versión); si no hay red, la guardada
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((r) => { const c = r.clone(); caches.open(APP).then((x) => x.put('/', c)); return r; }).catch(() => caches.match('/')));
    return;
  }
  // código y estilos con huella en el nombre: no cambian nunca
  if (url.origin === location.origin && url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const c = r.clone(); caches.open(APP).then((x) => x.put(req, c)); return r; })));
    return;
  }
  // GIF y fotos de ejercicios: del móvil si ya están
  if (url.pathname.includes('/storage/v1/object/public/ejercicios/')) {
    e.respondWith(caches.open(MEDIA).then((c) => c.match(req.url).then((hit) => hit || fetch(req).then((r) => { if (r.ok) c.put(req.url, r.clone()); return r; }))));
  }
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'PR Club', {
    body: d.body || '', tag: d.tag, renotify: !!d.tag, vibrate: d.tag === 'descanso' ? [300, 120, 300] : undefined, icon: '/icono-512.png', badge: '/icono-180.png', data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const v of ventanas) if (v.url.startsWith(self.location.origin)) { await v.focus(); return v.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
