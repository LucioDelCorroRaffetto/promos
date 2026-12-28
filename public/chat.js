// Panel del asistente: dibuja la charla. Quién contesta es src/asistente.js, en segundo plano.
// La conversación vive solo mientras la página está abierta: no se guarda ni se manda.
import { pedirUbicacion } from './ubicacion.js';

const $ = (id) => document.getElementById(id);
const INICIO = ['Quiero comer un Mac', '¿Qué hay de bueno hoy?', 'Súper para mañana', 'Voy a gastar 50 mil en ropa'];
const LOCALES_A_LA_VISTA = 5;

export function crearChat({ preguntar, esc, icono, urlSegura, fichas, elegirBancos }) {
  const panel = $('asistente'); const charla = $('charla'); const caja = $('pregunta');
  const angosta = matchMedia('(max-width: 699px)');
  let ctx = null; let ubicacion = null; let turno = 0; let pensando = false; let pendiente = ''; let ubicando = false;

  // El texto llega como texto plano: se escapa y recién ahí se marca lo que va en negrita.
  const rico = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const chip = (c) => (typeof c === 'string'
    ? `<button type="button" class="chip" data-decir="${esc(c)}">${esc(c)}</button>`
    : `<button type="button" class="chip" data-accion="${esc(c.accion)}">${icono(c.accion === 'ubicacion' ? 'lugar' : 'tarjeta')}${esc(c.texto)}</button>`);

  function sumar(clase, html) {
    const d = document.createElement('div');
    d.className = `globito ${clase}`; d.innerHTML = html;
    charla.append(d);
    return d;
  }
  /** Deja a la vista el comienzo de la respuesta, con la pregunta arriba (no el final, que obliga a subir). */
  function mostrar(el) { charla.scrollTo({ top: el.offsetTop - 12, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }

  function bienvenida() {
    charla.innerHTML = `<div class="saludo"><img class="rata" src="rata.svg" alt="" width="88" height="88"><h3>¿Qué comprás, colega rata?</h3>
      <p>Contame con tus palabras y te digo cómo pagar menos: qué promo usar, qué día y, si el banco lo publica, en qué locales.</p>
      <div class="sugerencias">${INICIO.map(chip).join('')}</div></div>`;
    $('asistenteNueva').hidden = true;
  }

  function bloqueLocales(l) {
    if (!l?.lista.length) return '';
    const fila = (x) => {
      const donde = x.lat ? `${x.lat},${x.lon}` : `${x.comercio ?? l.comercio}, ${x.dir}, ${x.zona}`;
      return `<li>${icono('lugar')}<span><b>${esc(x.comercio ? `${x.comercio}: ${x.dir}` : x.dir)}</b><small>${esc([x.zona, x.km !== undefined ? (l.aprox ? (x.km < 1 ? 'a menos de 1 km' : `a unos ${Math.round(x.km)} km`) : x.km < 1 ? `a ${Math.max(100, Math.round(x.km * 10) * 100)} m` : `a ${String(x.km).replace('.', ',')} km`) : ''].filter(Boolean).join(' · '))}</small></span>
        <a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(donde)}" target="_blank" rel="noopener noreferrer" aria-label="Ver ${esc(x.dir)} en el mapa">Mapa</a></li>`;
    };
    const resto = l.lista.slice(LOCALES_A_LA_VISTA);
    return `<ul class="locales">${l.lista.slice(0, LOCALES_A_LA_VISTA).map(fila).join('')}</ul>${resto.length ? `<details class="mas-locales"><summary>Ver ${resto.length} más</summary><ul class="locales">${resto.map(fila).join('')}</ul></details>` : ''}`;
  }

  async function decir(texto) {
    texto = texto.trim();
    if (!texto) return;
    if (pensando) { pendiente = texto; return; } // escribió antes de que termine: sale después
    const n = ++turno;
    pensando = true;
    charla.querySelector('.saludo')?.remove();
    for (const c of charla.querySelectorAll('.respuestas')) c.remove(); // las sugerencias viejas ya no van
    const mia = sumar('mio', esc(texto));
    const suya = sumar('suyo', '<span class="puntos" role="img" aria-label="Buscando"><i></i><i></i><i></i></span>');
    $('asistenteNueva').hidden = false;
    mostrar(mia);
    let r;
    try { r = await preguntar(texto, ctx, ubicacion); } catch { r = null; }
    if (n !== turno) return; // empezó otra charla mientras tanto
    pensando = false;
    if (!r) {
      suya.innerHTML = `<p>No pude cargar las promos. Fijate si tenés internet y probá de nuevo.</p><div class="respuestas">${chip(texto)}</div>`;
    } else {
      ctx = r.ctx;
      const enlaces = r.enlaces.map((e) => ({ ...e, url: urlSegura(e.url) })).filter((e) => e.url);
      suya.innerHTML = `<p>${rico(r.texto)}</p>${bloqueLocales(r.locales)}${r.promos.length ? `<ul class="fichas">${fichas(r.promos)}</ul>` : ''}
        ${enlaces.map((e) => `<a class="boton-secundario" href="${e.url}" target="_blank" rel="noopener noreferrer">${esc(e.texto)}${icono('afuera')}</a>`).join('')}
        ${r.chips.length ? `<div class="respuestas">${r.chips.map(chip).join('')}</div>` : ''}`;
    }
    mostrar(mia);
    if (pendiente) { const p = pendiente; pendiente = ''; decir(p); }
  }

  function ubicar() {
    if (ubicando) return;
    ubicando = true;
    const aviso = sumar('suyo', '<p>Pidiendo tu ubicación…</p>');
    mostrar(aviso);
    const n = turno;
    pedirUbicacion().then(
      (p) => { aviso.remove(); ubicacion = p; if (n === turno) decir('Cerca mío'); },
      (e) => { aviso.innerHTML = `<p>${esc(e.message)}</p>`; if (n === turno) caja.focus(); },
    ).finally(() => { ubicando = false; });
  }

  function abrir() {
    if (panel.open) return;
    if (!charla.children.length) bienvenida();
    // En el celu ocupa la pantalla; en la PC queda al costado y la página se sigue usando.
    if (angosta.matches) panel.showModal(); else panel.show();
    $('abrirAsistente').hidden = true;
    if (!angosta.matches) caja.focus();
  }

  $('abrirAsistente').addEventListener('click', abrir);
  $('asistenteCerrar').addEventListener('click', () => panel.close());
  panel.addEventListener('close', () => { $('abrirAsistente').hidden = false; $('abrirAsistente').focus({ preventScroll: true }); });
  panel.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !angosta.matches) panel.close(); });
  $('asistenteNueva').addEventListener('click', () => { turno++; pensando = false; pendiente = ''; ctx = null; ubicacion = null; bienvenida(); caja.focus(); });
  $('asistenteForm').addEventListener('submit', (ev) => { ev.preventDefault(); const t = caja.value; caja.value = ''; decir(t); });
  charla.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (b?.dataset.decir) decir(b.dataset.decir);
    else if (b?.dataset.accion === 'ubicacion') ubicar();
    else if (b?.dataset.accion === 'bancos') { esperaBancos = true; elegirBancos(); }
  });

  let esperaBancos = false;
  return {
    preguntar(texto) { abrir(); decir(texto); },
    /** Volvió de elegir sus bancos: se repite la búsqueda con lo que tiene. */
    cambiaronBancos(nombres) {
      if (!esperaBancos) return;
      esperaBancos = false;
      if (nombres.length && panel.open) decir(ctx?.tema ? 'Con mis bancos' : '¿Qué hay de bueno hoy?');
    },
  };
}
