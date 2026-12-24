// Fuente: Supermercados Día (diaonline.supermercadosdia.com.ar/medios-de-pago-y-promociones).
// Tienda VTEX IO: la página trae embebido (render del servidor) el bloque "cards" con cada promo:
// días (daysToShow), online/sucursal (availableOn), entidades (associatedBanks), legales (terms) y
// un título interno (__editorItemTitle). Un solo pedido HTML por corrida (~1,3 MB).
// El bloque aparece dos veces: en "props" (valores por defecto, viejos) y en "content" (lo que
// carga el equipo de Día, vigente): se usa el de "content".
// robots.txt prohíbe /account, /checkout, /busca, /buscapagina, etc.: esta página está permitida.
// Sirve para entidades sin lector propio: Mercado Pago, Cuenta DNI, Columbia, Sidecreer, ANSES...
import { esperar } from './http.js';
import { fechaTexto } from './uala.js';
import { inferirRubro } from '../modelo.js';
import { hoyAR, normalizar } from '../texto.js';
import { entidadDesdeTexto, mediosDesdeTexto, topeDesdeTexto, fechasDesdeTexto } from './entidades-texto.js';

const WEB = 'https://diaonline.supermercadosdia.com.ar/medios-de-pago-y-promociones';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'dia', entidad: 'todos', nombre: 'Supermercados Día (promos bancarias)', pausaMs: 1_000 };

const CLAVES_DIAS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Recorta el JSON balanceado que empieza en s[i] ('[' o '{'). */
function balanceado(s, i) {
  let d = 0, str = false, esc = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === '[' || c === '{') d++;
    else if (c === ']' || c === '}') { d--; if (d === 0) return s.slice(i, j + 1); }
  }
  return null;
}

/** Saca del HTML los arreglos "cards"; prefiere los que están dentro de "content" (vigentes). */
export function tarjetasDesdeHtml(html) {
  const grupos = [];
  const clave = '"cards":[';
  for (let i = html.indexOf(clave); i >= 0; i = html.indexOf(clave, i + 1)) {
    const txt = balanceado(html, i + clave.length - 1);
    if (!txt) continue;
    let arr;
    try { arr = JSON.parse(txt); } catch { continue; }
    if (!Array.isArray(arr) || !arr.some((c) => c && 'terms' in c)) continue;
    const antes = html.slice(Math.max(0, i - 300_000), i);
    grupos.push({ arr, enContent: antes.lastIndexOf('"content":{') > antes.lastIndexOf('"props":{') });
  }
  if (!grupos.length) throw new Error('Día: no encontré el bloque "cards" en la página');
  const content = grupos.filter((g) => g.enContent);
  return (content.length ? content : grupos).flatMap((g) => g.arr);
}

/** Porcentaje: el del título interno ("MP  15%") o el primero de los legales que no sea tasa/CFT. */
export function porcentaje(titulo = '', terms = '') {
  const t = /(\d{1,2})\s*%/.exec(titulo);
  if (t && Number(t[1]) > 0) return Number(t[1]);
  for (const m of String(terms).matchAll(/(\d{1,2})(?:,\d+)?\s*%/g)) {
    const n = Number(m[1]);
    const crudo = String(terms).slice(Math.max(0, m.index - 30), m.index);
    const antes = normalizar(crudo.slice(crudo.lastIndexOf('%') + 1)); // sin el "0%" anterior
    // "TASA NOMINAL ANUAL (TNA) 0%", "CFT 0%": se descartan (además de los 0 %).
    if (n > 0 && !/\b(cft\w*|tna|tea|tem|tasa|efectiva|nominal|anual)\b(\s+\w+){0,2}\s*$/.test(antes)) return n;
  }
  // Sin %: "EN UN CONSUMO DE $60.000 RECIBIRÁ UN REINTEGRO DE $15.000" -> 25.
  const ej = /(?:compra|consumo)\s+(?:realizada\s+)?(?:en\s+1\s+pago\s+)?de\s+\$\s*([\d.]+)[^$]{0,60}?reintegro\s+de\s+\$\s*([\d.]+)/i.exec(String(terms));
  if (ej) {
    const pct = Math.round((Number(ej[2].replace(/\./g, '')) / Number(ej[1].replace(/\./g, ''))) * 100);
    if (pct > 0 && pct < 100) return pct;
  }
  return null;
}

/** "3CSI TC", "3CI - Naranja", "PLAN 3 CUOTAS SIN INTERÉS", "DE 2 A 3 CUOTAS SIN INTERÉS" -> 3. */
export function cuotas(titulo = '', terms = '') {
  const t = /\b(\d{1,2})\s*cs?i\b/i.exec(titulo);
  if (t) return Number(t[1]);
  let max = null;
  for (const m of String(terms).matchAll(/(\d{1,2})\s*cuotas\s+sin\s+inter/gi)) if (Number(m[1]) > 1) max = Math.max(max ?? 0, Number(m[1]));
  return max;
}

const finDeMes = (anio, mes) => `${anio}-${String(mes).padStart(2, '0')}-${String(new Date(Date.UTC(anio, mes, 0)).getUTCDate()).padStart(2, '0')}`;

/** Vigencia desde los legales: fechas dd/mm/aaaa, "31 de diciembre de 2026" o "meses de noviembre y diciembre de 2026". */
export function vigencia(terms = '') {
  const s = String(terms ?? '').replace(/\/(\d)\.(\d{3})\b/g, '/$1$2'); // "19/11/2.026"
  const f = fechasDesdeTexto(s).filter((x) => /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x)).sort();
  if (f.length) return { desde: f.length > 1 ? f[0] : null, hasta: f[f.length - 1] };
  // Fecha en letras ("31 de diciembre de 2026") y/o meses ("lunes de diciembre 2026"): gana la más lejana.
  let r = { desde: null, hasta: fechaTexto(s) };
  const t = normalizar(s);
  const m = new RegExp(`((?:${MESES.join('|')})(?:\\s+(?:y\\s+)?(?:${MESES.join('|')}))*)\\s+(?:de|del)?\\s*(20\\d\\d)`).exec(t);
  if (m) {
    const meses = m[1].split(/\s+(?:y\s+)?/).map((x) => MESES.indexOf(x.trim()) + 1).filter(Boolean);
    const anio = Number(m[2]);
    const hastaMes = finDeMes(anio, Math.max(...meses));
    if (!r.hasta || hastaMes.slice(0, 7) > r.hasta.slice(0, 7)) r = { desde: `${anio}-${String(Math.min(...meses)).padStart(2, '0')}-01`, hasta: hastaMes };
  }
  return r;
}

/** Tope del texto, salvo que diga "sin tope" antes. */
export function tope(terms = '', pct = null) {
  let s = String(terms ?? '');
  // Legales con varios planes ("PLAN INICIAL: 20% ... TOPE $3.000; PLAN ...: 25% ... TOPE $5.000"):
  // el tope que corresponde es el que sigue al % de esta promo.
  if (pct) {
    const i = s.search(new RegExp(`\\b${pct}\\s*%`));
    if (i > 0 && topeDesdeTexto(s.slice(i))) s = s.slice(i);
  }
  const t = topeDesdeTexto(s);
  if (!t) return null;
  const sin = normalizar(s).indexOf('sin tope');
  const con = normalizar(s).search(/tope[^$]{0,40}?\d/);
  return sin >= 0 && (con < 0 || sin < con) ? null : t;
}

/** Entidades de una tarjeta. MODO + banco = promo del banco pagando con MODO. */
export function entidades(c) {
  const nombres = (c.associatedBanks ?? []).map((b) => String(b?.__editorItemTitle ?? '').trim()).filter(Boolean);
  let ids = [...new Set(nombres.map((n) => entidadDesdeTexto(n)).filter(Boolean))];
  if (!ids.length) {
    const id = entidadDesdeTexto(c.__editorItemTitle) ?? entidadDesdeTexto(String(c.terms ?? '').slice(0, 400));
    ids = [id ?? 'todos'];
  }
  const conModo = ids.includes('modo') && ids.length > 1;
  if (conModo) ids = ids.filter((x) => x !== 'modo');
  return { ids, conModo };
}

const slug = (s) => normalizar(s).replace(/\s+/g, '-').slice(0, 60) || 'promo';

/** Una tarjeta de Día -> una promo por entidad. */
export function convertir(c) {
  const terms = String(c.terms ?? '').trim();
  const nombre = String(c.__editorItemTitle ?? '').trim();
  const { ids, conModo } = entidades(c);
  const flags = c.daysToShow ?? {};
  const dias = CLAVES_DIAS.map((k, i) => (flags[k] ? i + 1 : 0)).filter(Boolean);
  const pct = porcentaje(nombre, terms);
  const nCuotas = cuotas(nombre, terms);
  const vig = vigencia(terms);
  const base = new Set(mediosDesdeTexto(terms));
  if (conModo) { base.delete('qr'); base.delete('modo'); base.add('qr-modo'); }
  const on = c.availableOn ?? {};
  if (on.online) base.add('online');
  if (on.store) base.add('presencial');
  const titulo = [pct ? `${pct}% de ${/descuento/i.test(terms) && !/reintegro/i.test(terms) ? 'descuento' : 'reintegro'}` : '',
    nCuotas ? `${nCuotas} cuotas sin interés` : ''].filter(Boolean).join(' y ');
  return ids.map((entidad) => ({
    id: `dia:${slug(nombre)}${ids.length > 1 ? `-${entidad}` : ''}`,
    entidad,
    comercio: 'Día',
    rubro: inferirRubro('supermercado'),
    titulo: `${titulo || nombre} en Día${on.online && !on.store ? ' (online)' : !on.online && on.store ? ' (sucursales)' : ''}`,
    descuentoPct: pct,
    cuotas: nCuotas,
    tope: tope(terms, pct),
    dias: dias.length === 7 || !dias.length ? [] : dias,
    desde: vig.desde,
    hasta: vig.hasta,
    medios: [...base],
    condiciones: terms.replace(/\s+/g, ' ').slice(0, 700),
    url: WEB,
    fuente: 'dia',
    meta: { nombreInterno: nombre, bancos: (c.associatedBanks ?? []).map((b) => b?.__editorItemTitle).filter(Boolean) },
  }));
}

/** Promos activas, con % o cuotas y no vencidas. */
export function promosDesdeHtml(html, hoy = hoyAR()) {
  const promos = new Map();
  for (const c of tarjetasDesdeHtml(html)) {
    if (c?.active === false) continue;
    for (const p of convertir(c)) {
      if (!(p.descuentoPct || p.cuotas)) continue;
      if (p.hasta && p.hasta < hoy) continue;
      promos.set(p.id, p);
    }
  }
  return [...promos.values()];
}

/** Un solo pedido HTML: `maxPaginas` y `anteriores` no se usan. */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {} } = {}) {
  void maxPaginas; void anteriores;
  let html;
  for (let intento = 0; ; intento++) {
    try {
      const r = await fetch(WEB, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`Día: HTTP ${r.status}`);
      html = await r.text();
      break;
    } catch (e) {
      if (intento >= 2) throw e;
      await esperar(2000 * (intento + 1));
    }
  }
  const promos = promosDesdeHtml(html);
  log(`  dia: ${promos.length} promos vigentes`);
  return { promos, completa: promos.length > 0 };
}
