// Fuente: Banco Nación — promos de "Semana Nación" (semananacion.com.ar, el sitio de promociones de bna.com.ar).
// La portada /semananacion es una página Next.js que trae en __NEXT_DATA__ los carruseles de promos
// con datos estructurados (días, %, cuotas, tope, medios, vigencia, rubro).
// robots.txt de semananacion.com.ar prohíbe /api, /admin, /_sites y /login: NO usamos su /api ni el
// backend que llama el buscador; solo leemos la página pública /semananacion (permitida).
// Limitación: la portada muestra una selección (~30 promos), no el catálogo completo del buscador.
import { inferirRubro } from '../modelo.js';
import { hoyAR } from '../texto.js';

const SITIO = 'https://semananacion.com.ar';
const PORTADA = `${SITIO}/semananacion`;
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'nacion', entidad: 'nacion', nombre: 'Banco Nación (Semana Nación)', pausaMs: 1_000 };

const DIAS = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };
const FRECUENCIA = { monthly: 'Mensual', weekly: 'Semanal', daily: 'Diario', transaction: 'Por compra', promotion: 'Por vigencia' };
const MEDIOS = {
  'mc-credit': ['credito', 'mastercard'],
  'visa-credit': ['credito', 'visa'],
  'mc-debit': ['debito', 'mastercard'],
  'visa-debit': ['debito', 'visa'],
  modo: ['qr-modo'],
  'pay-with-bna': ['bna+'],
  'pay-with-bna-through-app': ['bna+'],
  'bna+': ['bna+'],
  'bna+_exclusive': ['bna+'],
};

const sinHTML = (s = '') =>
  String(s ?? '').replace(/<br\s*\/?>/gi, '. ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').replace(/\s+\./g, '.').replace(/(\.\s*){2,}/g, '. ').replace(/([!?])\./g, '$1').replace(/^[.\s]+|[.\s]+$/g, '').trim();

/** ["MO","WE"] -> [1,3]; los 7 o vacío -> [] */
export function leerDias(activeDays = []) {
  const d = [...new Set(activeDays.map((x) => DIAS[x]).filter(Boolean))].sort((a, b) => a - b);
  return d.length === 7 ? [] : d;
}

export function leerMedios(productos = []) {
  const m = new Set();
  for (const p of productos) for (const x of MEDIOS[p] ?? []) m.add(x);
  return [...m];
}

/** Saca de __NEXT_DATA__ todas las promos completas (las que traen `incentive`), sin repetir. */
export function promosDeNextData(nextData) {
  const vistas = new Map();
  (function recorrer(o) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) return o.forEach(recorrer);
    if (o._id && o.incentive && o.promotionTitle && !vistas.has(o._id)) vistas.set(o._id, o);
    for (const k in o) recorrer(o[k]);
  })(nextData);
  return [...vistas.values()];
}

export function nextDataDeHTML(html = '') {
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error('Nación: la página no trae __NEXT_DATA__ (¿cambió el sitio?)');
  return JSON.parse(m[1]);
}

/**
 * Convierte una promo de Semana Nación en Promo.
 * @returns {import('../modelo.js').Promo}
 */
export function convertir(x) {
  const inc = x.incentive ?? {};
  const pct = Number(inc.discount?.value) || null;
  const cuotasLista = (inc.installment?.value ?? []).map(Number).filter((n) => n > 0);
  const cuotas = cuotasLista.length ? Math.max(...cuotasLista) : null;
  const limite = Number(inc.discount?.cashbackLimit) || 0;
  const custom = sinHTML(inc.custom?.value || inc.shortCustom?.value);
  const comercio = sinHTML(x.promotionTitle);
  // Primero la primera categoría sola (si hay varias, juntas confunden: "Librerías, Perfumerías" -> farmacia).
  const categorias = (x.categories ?? []).map((c) => c.label);

  const partes = [];
  if (pct) partes.push(`${pct}% de ahorro`);
  if (cuotas) partes.push(`${inc.installment?.type === 'limit' ? 'hasta ' : ''}${cuotasLista.length > 1 ? cuotasLista.join(', ').replace(/, (\d+)$/, ' o $1') : cuotas} cuotas sin interés`);
  if (custom) partes.push(custom);

  let url = String(x.url ?? '').trim();
  if (url && !/^https?:/i.test(url)) url = `${PORTADA}/${url.replace(/^\/+/, '')}`;

  return {
    id: `nacion:${x._id}`,
    entidad: 'nacion',
    comercio,
    rubro: inferirRubro(categorias[0], comercio, categorias.join(', ')),
    titulo: partes.join(' y ') || comercio,
    descuentoPct: pct,
    cuotas,
    tope: limite > 0 ? { monto: limite, frecuencia: FRECUENCIA[inc.discount?.cashbackFrequency] ?? null } : null,
    dias: leerDias(x.activeDays),
    desde: x.startDate ? String(x.startDate).slice(0, 10) : null,
    hasta: x.endDate ? String(x.endDate).slice(0, 10) : null,
    medios: leerMedios(x.promotionProducts),
    condiciones: [sinHTML(x.description), sinHTML(x.additionalDescription)].filter(Boolean).join('. '),
    url: url || PORTADA,
    fuente: 'nacion',
  };
}

async function getHTML(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  return res.text();
}

/**
 * Lee las promos publicadas en la portada de Semana Nación (1 pedido).
 * `maxPaginas` existe por compatibilidad: hay una sola página.
 */
export async function leer({ maxPaginas = Infinity, anteriores, log = () => {} } = {}) {
  if (maxPaginas < 1) return { promos: [], completa: false };
  const hoy = hoyAR();
  const crudas = promosDeNextData(nextDataDeHTML(await getHTML(PORTADA)));
  const promos = crudas
    .filter((x) => !x.disabled)
    .map(convertir)
    .filter((p) => !p.hasta || p.hasta >= hoy);
  log(`  nacion: ${promos.length} promos vigentes en la portada (${crudas.length} publicadas)`);
  return { promos, completa: true };
}
