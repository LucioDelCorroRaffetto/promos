// Service worker: la app abre aunque no haya red (muestra la última búsqueda guardada).
const CACHE = 'promos-v11';
const LOGOS = 'promos-logos'; // no cambian nunca: sobreviven a las versiones de la app
const ARCHIVOS = ['./', 'index.html', 'app.js', 'cuenta.js', 'marcas.js', 'estilos.css', 'icono.svg', 'manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== LOGOS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Red primero (datos siempre frescos); si no hay red, lo último guardado.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Las búsquedas (con tus bancos en la dirección) no se guardan en el caché.
  if (new URL(req.url).pathname.includes('/api/')) return;
  if (/\/(logos|fotos)\//.test(new URL(req.url).pathname)) {
    e.respondWith(caches.open(LOGOS).then(async (c) => {
      const guardado = await c.match(req);
      if (guardado) return guardado;
      const res = await fetch(req);
      if (res.ok) {
        await c.put(req, res.clone());
        const ks = await c.keys();
        if (ks.length > 500) await Promise.all(ks.slice(0, 100).map((k) => c.delete(k)));
      }
      return res;
    }));
    return;
  }
  // Los datos pesan: se muestran los guardados al instante y se renuevan por detrás.
  if (new URL(req.url).pathname.includes('/datos/')) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const guardada = await c.match(req);
      const nueva = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
      return guardada ?? nueva;
    }));
    return;
  }
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r ?? caches.match('./'))),
  );
});
