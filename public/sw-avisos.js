// Avisos al celular, dentro del service worker (lo carga sw.js). Mostrar siempre algo es obligatorio:
// si no, el navegador da de baja los avisos.
self.addEventListener('push', (e) => {
  let a = {};
  try { a = e.data.json() ?? {}; } catch { /* aviso vacío o roto */ }
  const texto = (x, siFalta, max) => (typeof x === 'string' && x ? x.slice(0, max) : siFalta);
  e.waitUntil(self.registration.showNotification(texto(a.titulo, 'Hoy hay promos para vos', 100), {
    body: texto(a.texto, 'Tocá para verlas.', 600),
    tag: 'hoy', // uno nuevo reemplaza al anterior: nunca se amontonan
    icon: 'icono-192.png', badge: 'icono-aviso.png', lang: 'es-AR',
    data: { ids: (Array.isArray(a.ids) ? a.ids : []).filter((x) => typeof x === 'string').slice(0, 10) },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const ids = e.notification.data?.ids ?? [];
  e.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = abiertas.find((c) => c.url.startsWith(self.registration.scope));
    // La dirección se arma acá: un aviso nunca puede llevar a otra página.
    if (!app) return self.clients.openWindow(`${self.registration.scope}${ids.length ? `#aviso=${ids.map(encodeURIComponent).join(',')}` : ''}`);
    await app.focus().catch(() => {});
    if (ids.length) app.postMessage({ tipo: 'aviso', ids });
  })());
});
