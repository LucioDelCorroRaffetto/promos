// Service worker: la app abre aunque no haya red (muestra la última búsqueda guardada).
importScripts('sw-avisos.js'); // avisos al celular: recibirlos y abrirlos
const CACHE = 'promos-v45';
const LOGOS = 'promos-logos'; // no cambian nunca: sobreviven a las versiones de la app
const ARCHIVOS = ['./', 'index.html', 'app.js', 'cuenta.js', 'chat.js', 'historial.js', 'ubicacion.js', 'marcas.js', 'nombres.js', 'comercio.js', 'destinos.js', 'destinos-creditos.js', 'estilos.css', 'icono.svg', 'icono-192.png', 'icono-512.png', 'rata.svg', 'topes.js', 'compras-vista.js', 'semana-vista.js', 'tarjetas.js', 'avisos.js', 'instalar.js', 'sw-avisos.js', 'manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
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
  if (/\/(logos|fotos|destinos)\//.test(new URL(req.url).pathname)) {
    e.respondWith(caches.open(LOGOS).then(async (c) => {
      const guardado = await c.match(req);
      if (guardado) return guardado;
      const res = await fetch(req);
      if (res.ok) {
        try {
          await c.put(req, res.clone());
          const ks = await c.keys();
          if (ks.length > 500) await Promise.all(ks.slice(0, 100).map((k) => c.delete(k)));
        } catch { /* sin espacio: se muestra igual */ }
      }
      return res;
    }));
    return;
  }
  // Datos: los nuevos si llegan en 3 segundos; si no, los guardados (y los nuevos quedan para la próxima).
  if (new URL(req.url).pathname.includes('/datos/')) {
    const nueva = fetch(req).then(async (res) => {
      if (res.ok) { const copia = res.clone(); await caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {}); }
      return res;
    });
    e.waitUntil(nueva.catch(() => {}));
    e.respondWith((async () => {
      const guardada = await caches.match(req);
      if (!guardada) return nueva;
      return Promise.race([nueva.then((r) => (r.ok ? r : guardada)).catch(() => guardada), new Promise((ok) => setTimeout(ok, 3000, guardada))]);
    })());
    return;
  }
  // no-cache: pregunta si cambió. Si no, por 10 minutos se mezclarían archivos de dos versiones.
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {}); }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r ?? (req.mode === 'navigate' ? caches.match('./') : Response.error()))),
  );
});
