// Fuente: Banco Comafi (promocionescomafi.com, el buscador oficial al que linkea comafi.com.ar,
// armado sobre la plataforma "Te va bien"). robots.txt: "User-agent: *" sin Disallow.
// El listado completo sale en UN pedido JSON (/json/apps/benefits.aspx?pagesize=500, ~200 promos)
// con %, cuotas, días, vigencia, rubro y tarjetas. Los nombres de rubro y tarjeta vienen de
// /json/apps/trades.aspx y products.aspx (JS "Trades=[...]"). El tope solo está en la página de
// cada promo (HTML): se pide para promos nuevas o que cambiaron, con un máximo por corrida.
import { esperar } from './http.js';
import { inferirRubro } from '../modelo.js';

const WEB = 'https://www.promocionescomafi.com';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'comafi', entidad: 'comafi', nombre: 'Banco Comafi', pausaMs: 1_000 };

export const DIAS_DETALLE = 30;
export function detalleReciente(fecha, hoy = new Date()) {
  return !!fecha && (hoy - new Date(`${fecha}T00:00:00Z`)) / 86_400_000 < DIAS_DETALLE;
}

/** Segmentos de cliente (campo c). */
const CANALES = { 1346: 'Plan Sueldo', 1347: 'Negocios y Pyme', 1350: 'Premium', 1479: 'Premium Platinum', 1352: 'Único Black' };
/** Tarjetas (campo o), por si products.aspx no responde. */
const PRODUCTOS = {
  161: 'Tarjeta de crédito Visa', 162: 'Tarjeta de crédito Mastercard', 164: 'Tarjeta de débito Visa',
  190: 'Tarjeta Mastercard Platinum', 191: 'Tarjeta Mastercard Black', 194: 'Tarjeta Visa Platinum',
  195: 'Tarjeta Visa Signature', 209: 'Tarjeta de crédito Mastercard Gold', 210: 'Tarjeta de crédito Visa Gold',
};

async function getTexto(url, { reintentos = 2, timeoutMs = 20000, accept = '*/*' } = {}) {
  let ultimoError;
  for (let intento = 0; intento <= reintentos; intento++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: accept }, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
      return await res.text();
    } catch (e) {
      ultimoError = e;
      if (intento < reintentos) await esperar(2000 * (intento + 1));
    }
  }
  throw ultimoError;
}

/** "Trades=[{"id":1,"name":"x"}]" -> Map(id -> name) */
export function leerTabla(js = '') {
  const i = js.indexOf('[');
  if (i < 0) return new Map();
  try {
    return new Map(JSON.parse(js.slice(i, js.lastIndexOf(']') + 1)).map((x) => [x.id, x.name]));
  } catch {
    return new Map();
  }
}

/** 261201 (aammdd) -> '2026-12-01' */
export function fechaAAMMDD(n) {
  const s = String(n ?? '');
  return /^\d{6}$/.test(s) ? `20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4, 6)}` : null;
}

/** "23456" con 1 = domingo ... 7 = sábado -> [1..7] con 1 = lunes; todos -> [] */
export function leerDias(a = '') {
  const dias = [...new Set([...String(a)].map(Number).filter((d) => d >= 1 && d <= 7).map((d) => (d === 1 ? 7 : d - 1)))];
  return dias.length === 7 || !dias.length ? [] : dias.sort((x, y) => x - y);
}

export function leerMedios(x, productos = new Map()) {
  const m = new Set();
  for (const id of x.o ?? []) {
    const n = String((productos instanceof Map ? productos.get(id) : null) ?? PRODUCTOS[id] ?? '').toLowerCase();
    if (n.includes('visa')) m.add('visa');
    if (n.includes('mastercard')) m.add('mastercard');
    if (/d[eé]bito/.test(n)) m.add('debito');
    else if (n) m.add('credito');
  }
  const ct = String(x.ct ?? '').toLowerCase();
  if (ct.includes('modo')) m.add('qr-modo');
  if (/d[eé]bito/.test(ct)) m.add('debito');
  return [...m];
}

function armarTitulo(x) {
  const d = Number(x.d) || 0;
  const q = Number(x.q) || 0;
  const base = {
    405: '2x1',
    406: `${q} cuotas sin interés`,
    407: `${d}% de ahorro`,
    408: 'Obsequio',
    409: `${d}% de ahorro + ${q} cuotas sin interés`,
    416: `${q} cuotas fijas`,
    417: `${d}% de ahorro + ${q} cuotas fijas`,
    427: 'Bonificación',
  }[x.t] ?? (d ? `${d}% de ahorro` : q ? `${q} cuotas` : 'Beneficio');
  return x.ct ? `${base} (${x.ct})` : base;
}

export const linkPromo = (x) =>
  `${WEB}/${x.i}-${String(x.b ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ /g, '-').replace(/[^a-z0-9-]/gi, '')}.benefit.aspx`;

/**
 * Convierte un ítem de /json/apps/benefits.aspx en Promo.
 * @param {object} x ítem compacto (i, t, d, q, a, b, ct, c, r, o, f, e)
 * @param {{rubros?: Map<number,string>, productos?: Map<number,string>}} [tablas]
 */
export function convertir(x, { rubros = new Map(), productos = new Map() } = {}) {
  const comercio = String(x.b ?? '').trim();
  const nombresRubro = (x.r ?? []).map((id) => rubros.get(id)).filter(Boolean);
  const sinInteres = [406, 409].includes(x.t);
  const segmentos = (x.c ?? []).map((id) => CANALES[id]).filter(Boolean);
  const titulo = armarTitulo(x);
  return {
    id: `comafi:${x.i}`,
    entidad: 'comafi',
    comercio,
    rubro: inferirRubro(nombresRubro.join(' '), comercio),
    titulo,
    descuentoPct: Number(x.d) > 0 ? Number(x.d) : null,
    cuotas: sinInteres && Number(x.q) > 0 ? Number(x.q) : null,
    tope: null,
    dias: leerDias(x.a),
    desde: fechaAAMMDD(x.f),
    hasta: fechaAAMMDD(x.e),
    medios: leerMedios(x, productos),
    condiciones: segmentos.length ? `Exclusivo clientes ${segmentos.join(' / ')}.` : '',
    url: linkPromo(x),
    fuente: 'comafi',
    meta: { listaHuella: [titulo, x.a, x.f, x.e, (x.o ?? []).join(','), (x.c ?? []).join(',')].join('|'), detalle: false },
  };
}

const sinHtml = (s = '') =>
  String(s).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** De la página de la promo: tope (meta description) y condiciones (div.comment). */
export function leerDetalle(html = '') {
  const desc = /<meta name="description" content="([^"]*)"/i.exec(html)?.[1] ?? '';
  const legal = sinHtml(/<div class="comment more">([\s\S]*?)<\/div>/i.exec(html)?.[1] ?? '');
  let tope = null;
  const m = /Tope de reintegro(?: por ([a-zé ]+?))?:\s*\$\s*([\d.]+)/i.exec(desc);
  if (m) {
    const per = (m[1] ?? '').toLowerCase();
    const frecuencia = /mes/.test(per) ? 'Mensual' : /semana/.test(per) ? 'Semanal' : /d[ií]a/.test(per) ? 'Diario' : /total|promo/.test(per) ? 'Por vigencia' : /compra|transac/.test(per) ? 'Por compra' : null;
    tope = { monto: Number(m[2].replace(/\./g, '')), frecuencia };
  }
  // Las condiciones legales son larguísimas: nos quedamos con las primeras oraciones.
  let resumen = '';
  for (const o of legal.split(/(?<=\.)\s+/)) {
    if ((resumen + o).length > 450) break;
    resumen += `${resumen ? ' ' : ''}${o}`;
  }
  const modo = /exclusivo modo/i.test(html) || /(a trav[eé]s de|con|v[ií]a) (la app )?modo\b/i.test(legal);
  return { tope, condiciones: resumen, modo };
}

export function aplicarDetalle(p, html) {
  const d = leerDetalle(html);
  return {
    ...p,
    tope: d.tope ?? p.tope,
    medios: d.modo && !p.medios.includes('qr-modo') ? [...p.medios, 'qr-modo'] : p.medios,
    condiciones: [p.condiciones, d.condiciones].filter(Boolean).join(' '),
    meta: { ...p.meta, detalle: true, detalleEl: new Date().toISOString().slice(0, 10) },
  };
}

/**
 * @param {{anteriores?: Map<string, any>, maxDetalles?: number, maxPaginas?: number, log?: Function}} op
 * El catálogo entra en una sola página, así que `maxPaginas` no recorta nada.
 */
export async function leer({ anteriores = new Map(), maxDetalles = 250, maxPaginas = Infinity, log = () => {} } = {}) {
  void maxPaginas;
  const rubros = leerTabla(await getTexto(`${WEB}/json/apps/trades.aspx`));
  await esperar(info.pausaMs);
  const productos = leerTabla(await getTexto(`${WEB}/json/apps/products.aspx`));
  await esperar(info.pausaMs);
  const TAM = 500;
  const lista = JSON.parse(await getTexto(`${WEB}/json/apps/benefits.aspx?pagesize=${TAM}&sortcolumn=2&sortdesc=true&state=0&city=0`, { accept: 'application/json' }));
  if (!Array.isArray(lista)) throw new Error('Comafi respondió algo raro en el listado');
  log(`  comafi: listado ${lista.length} promos`);

  const items = lista.map((x) => {
    const p = convertir(x, { rubros, productos });
    const vieja = anteriores.get(p.id);
    const mismoListado = vieja?.meta?.detalle && vieja.meta.listaHuella === p.meta.listaHuella;
    const fechaDetalle = vieja?.meta?.detalleEl ?? vieja?.creadaEl?.slice(0, 10);
    const reusable = mismoListado ? (({ verificadaEl, creadaEl, huella, ...resto }) => resto)(vieja) : null;
    const pedir = !mismoListado || !detalleReciente(fechaDetalle);
    return { x, p, reusable, pedir, prioridad: mismoListado ? 1 : 0 };
  });

  const cola = items.filter((i) => i.pedir).sort((a, b) => a.prioridad - b.prioridad).slice(0, maxDetalles);
  let pedidos = 0;
  for (const item of cola) {
    try {
      await esperar(info.pausaMs);
      item.detallada = aplicarDetalle(item.p, await getTexto(item.p.url, { accept: 'text/html' }));
      pedidos++;
      if (pedidos % 50 === 0) log(`  comafi: ${pedidos}/${cola.length} detalles pedidos`);
    } catch (e) {
      log(`  comafi: no pude leer el detalle de ${item.x.i}: ${e.message}`);
    }
  }
  const promos = items.map((i) => i.detallada ?? i.reusable ?? i.p);
  const pendientes = items.filter((i) => i.pedir).length - pedidos;
  if (pendientes > 0) log(`  comafi: quedan ${pendientes} detalles (tope) por pedir; siguen en las próximas corridas`);
  // Si la lista llenó la página entera puede haber más: no la damos por completa.
  return { promos, completa: lista.length < TAM };
}
