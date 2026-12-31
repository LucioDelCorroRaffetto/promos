// Invitación a instalar la app en el celular. En Android el navegador avisa cuándo se puede y abre su propio cartel;
// en iPhone no existe ese botón, así que se muestran los pasos.
const CLAVE = 'promos.instalar'; // cuándo la cerró
const DESCANSO = 30 * 86_400_000; // si la cierra, no vuelve a aparecer por un mes

/** 'directo' (hay botón) | 'iphone' (pasos) | 'otraApp' (la abrió dentro de Instagram, Facebook…) | null */
export function comoInstalar({ ua = '', puntos = 0, tactil = false, instalada = false, evento = false }) {
  if (instalada) return null;
  const iphone = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && puntos > 1);
  if (/FBAN|FBAV|FB_IAB|Instagram|; wv\)/.test(ua)) return iphone || /Android/.test(ua) ? 'otraApp' : null;
  if (iphone) return 'iphone';
  return evento && tactil ? 'directo' : null; // en la PC alcanza con el botón que ya pone el navegador
}

/** ¿Sigue cerrada? Una fecha rota o del futuro (reloj cambiado) no la esconde para siempre. */
export const enDescanso = (cerrada, ahora = Date.now()) => Number.isFinite(cerrada) && cerrada <= ahora && ahora - cerrada < DESCANSO;

const TEXTO = {
  directo: 'Abrí las promos de un toque.',
  iphone: 'Tocá Compartir y después “Agregar a inicio”.',
  otraApp: 'Para instalarla, abrí esta página en tu navegador desde el menú de arriba.',
};

export function crearInstalar({ caja, enlace, icono, avisar, ventana = window }) {
  const { navigator: nav, localStorage: guardado } = ventana;
  let evento = null; let lista = false;
  const media = (q) => ventana.matchMedia?.(q).matches === true;
  const modo = () => comoInstalar({
    ua: nav.userAgent, puntos: nav.maxTouchPoints, tactil: media('(pointer: coarse)'), evento: Boolean(evento),
    instalada: lista || nav.standalone === true || media('(display-mode: standalone)'),
  });
  const cerrada = () => { try { return JSON.parse(guardado.getItem(CLAVE)); } catch { return null; } };
  const anotar = () => { try { guardado.setItem(CLAVE, String(Date.now())); } catch { /* modo privado: vuelve la próxima vez */ } };

  function pintar(pedida = false) {
    const m = modo();
    enlace.hidden = !m;
    const ver = Boolean(m) && (pedida || !enDescanso(cerrada()));
    caja.hidden = !ver;
    caja.innerHTML = ver ? `<img src="icono-192.png" alt="" width="44" height="44">
      <p><b>Instalá la app</b><span>${TEXTO[m]}</span></p>
      ${m === 'directo' ? '<button type="button" class="boton-principal" data-instalar>Instalar</button>' : ''}
      <button type="button" class="instalar-cerrar" data-cerrar aria-label="Cerrar la invitación a instalar">${icono('cerrar')}</button>` : '';
  }
  async function instalar() {
    const e = evento;
    if (!e) return pintar();
    evento = null; // cada permiso del navegador sirve una sola vez
    try {
      await e.prompt();
      if ((await e.userChoice)?.outcome !== 'accepted') anotar();
    } catch { avisar('No se pudo abrir. Buscá “Instalar app” en el menú del navegador'); }
    pintar();
  }
  ventana.addEventListener('beforeinstallprompt', (e) => {
    if (!media('(pointer: coarse)')) return;
    e.preventDefault(); evento = e; pintar();
  });
  ventana.addEventListener('appinstalled', () => { lista = true; evento = null; pintar(); avisar('¡Listo! Ya la tenés en tu pantalla de inicio'); });
  caja.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-instalar]')) return instalar();
    if (ev.target.closest('[data-cerrar]')) { anotar(); pintar(); }
  });
  enlace.addEventListener('click', () => {
    if (modo() === 'directo') return instalar();
    pintar(true); ventana.scrollTo({ top: 0 });
  });
  pintar();
}
