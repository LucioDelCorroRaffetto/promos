// Fuente: MODO (modo.com.ar/promos), la billetera de los bancos: promos de 30+ bancos que se
// pagan con MODO (QR, NFC, online). Solo páginas públicas permitidas por robots.txt:
//   - /promos/sitemap.xml: todas las promos publicadas (~35.000 slugs, la mayoría ya vencidas);
//   - /promos/sitemap-ai.xml: las destacadas del día (se leen primero);
//   - /promos/<slug>: cada página trae la promo completa embebida (payload RSC de Next.js).
// No se usa ninguna ruta /api/ (robots.txt la prohíbe en la raíz y la API de /promos/api/ la
// usa el navegador, no es una página): por eso no sabemos la lista exacta de bancos, que se
// infiere de los términos y condiciones.
//
// Como las páginas de promos vencidas siguen en el sitemap (devuelven la página sin promo), se
// recuerdan en data/modo-vistos.json para no volver a pedirlas todos los días. Cada corrida pide
// a lo sumo `maxDetalles` páginas (por defecto 1000 ≈ 20 min), empezando por las destacadas y los
// slugs más recientes; el resto queda para las próximas corridas (completa = false).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { esperar } from './http.js';
import { leerPorcentaje, leerCuotas } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { ARCHIVO } from '../almacen.js';
import { hoyAR } from '../texto.js';

const WEB = 'https://www.modo.com.ar/promos';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';
export const DIAS_REVISION = 7; // cada cuánto se vuelve a mirar una promo vigente que ya tenemos
export const POR_PAGINA = 50; // maxPaginas (modo rápido) se traduce a páginas de detalle: N * 50

export const info = { id: 'modo', entidad: 'modo', nombre: 'MODO', pausaMs: 1_000 };

// ---------------------------------------------------------------- HTML -> datos

/** Junta los pedazos self.__next_f.push([1,"..."]) del HTML en un solo texto. */
export function payloadRSC(html = '') {
  const partes = [];
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)) {
    try { partes.push(JSON.parse(`"${m[1]}"`)); } catch { /* pedazo raro: se ignora */ }
  }
  return partes.join('');
}

/** Devuelve el objeto JSON balanceado que empieza en s[i] ('{'). */
function objetoDesde(s, i) {
  let prof = 0;
  let enTexto = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (enTexto) {
      if (c === '\\') j++;
      else if (c === '"') enTexto = false;
      continue;
    }
    if (c === '"') enTexto = true;
    else if (c === '{') prof++;
    else if (c === '}' && --prof === 0) return s.slice(i, j + 1);
  }
  return null;
}

/** Texto referenciado como "$5a" en el payload (filas "5a:T<largo>,<texto>"). */
function resolverTexto(rsc, ref) {
  if (typeof ref !== 'string' || !/^\$[0-9a-f]+$/.test(ref)) return ref ?? '';
  const m = new RegExp(`(?:^|\\n|>)${ref.slice(1)}:T([0-9a-f]+),`).exec(rsc);
  if (!m) return '';
  const desde = m.index + m[0].length;
  // El largo viene en bytes UTF-8; cortamos por bytes para no pasarnos.
  const largo = parseInt(m[1], 16);
  return Buffer.from(rsc.slice(desde, desde + largo * 2), 'utf8').subarray(0, largo).toString('utf8');
}

/**
 * Saca la promo embebida en la página /promos/<slug>. null si la página no tiene promo
 * (vencida o inexistente: MODO responde 200 con la página vacía).
 */
export function extraerPromo(html) {
  const rsc = payloadRSC(html);
  const i = rsc.indexOf('{"promotion":{"card"');
  if (i < 0) return null;
  const crudo = objetoDesde(rsc, i);
  if (!crudo) return null;
  let o;
  try { o = JSON.parse(crudo).promotion; } catch { return null; }
  if (!o?.promotion?.slug) return null;
  const tyc = o.sections?.tyc?.contents?.map((c) => resolverTexto(rsc, c.description)).join(' ') ?? '';
  return { ...o, tyc };
}

// ---------------------------------------------------------------- datos -> Promo

export const sinHtml = (s = '') =>
  String(s ?? '')
    .replace(/<\/p>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const LETRAS = { L: 1, M: 2, X: 3, J: 4, V: 5, S: 6, D: 7 };

/** "LMXJVSD" -> [] (todos), "X" -> [3], "LV" -> [1, 5] */
export function leerDias(letras = '') {
  const dias = [...new Set([...String(letras).toUpperCase()].map((l) => LETRAS[l]).filter(Boolean))].sort((a, b) => a - b);
  return dias.length === 7 ? [] : dias;
}

const FRECUENCIA = { day: 'Diario', daily: 'Diario', week: 'Semanal', weekly: 'Semanal', month: 'Mensual', monthly: 'Mensual', promo: 'Por vigencia', promotion: 'Por vigencia', total: 'Por vigencia' };

const MARCAS = { visa: 'visa', master: 'mastercard', mastercard: 'mastercard', american_express: 'amex', amex: 'amex', cabal: 'cabal', maestro: 'maestro' };

/** Medios de pago a partir de trigger_params y payment_flow. */
export function leerMedios(x) {
  const tp = x.trigger_params ?? {};
  const m = new Set();
  const flujo = String(x.promotion?.payment_flow ?? '').toLowerCase().split(',').map((s) => s.trim());
  for (const f of flujo) {
    if (f === 'instore' || f === 'all') m.add('qr-modo');
    if (f.includes('nfc')) m.add('nfc');
    if (f.includes('physical')) m.add('tarjeta-fisica');
    if (/online|ecommerce|e-commerce|web/.test(f)) m.add('online');
  }
  if (tp.apply_to_credit) m.add('credito');
  if (tp.apply_to_debit) m.add('debito');
  if (tp.apply_to_pct) m.add('dinero-en-cuenta');
  for (const marca of [...(tp.credit_list ?? []), ...(tp.debit_list ?? [])]) {
    if (MARCAS[marca]) m.add(MARCAS[marca]);
  }
  return [...m];
}

/** Bancos nombrados en slug / nombre interno / legales (MODO no los publica fuera de su API). */
const BANCOS = [
  ['galicia', /galicia/],
  ['santander', /santander|supermiercoles/],
  ['bbva', /bbva|frances/],
  ['nacion', /\bbna\b|banco (de la )?nacion|-bna-|tdbna|bna\d|bna$/],
  ['provincia', /provincia de buenos aires|\bbapro\b|banco provincia/],
  ['macro', /macro/],
  ['icbc', /icbc/],
  ['credicoop', /credicoop/],
  ['supervielle', /supervielle/],
  ['comafi', /comafi/],
  ['ciudad', /banco ciudad|banco de la ciudad|-ciudad-/],
  ['hipotecario', /hipotecario/],
  ['patagonia', /banco patagonia|-patagonia-/],
  ['santafe', /santa fe|\bbsf\b|-bsf-/],
  ['entrerios', /entre rios|\bber\b|-ber-/],
  ['sanjuan', /san juan|\bbsj\b|-bsj-/],
  ['santacruz', /santa cruz|\bbsc\b|-bsc-/],
  ['corrientes', /banco de corrientes|-corrientes-/],
  ['columbia', /columbia/],
  ['bancor', /bancor\b|banco de cordoba/],
  ['brubank', /brubank/],
  ['openbank', /openbank/],
];

export function inferirBancos(...textos) {
  const t = ` ${textos.join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()} `;
  return BANCOS.filter(([, re]) => re.test(t)).map(([id]) => id);
}

const GENERICO = /^(consult[aá]\s.*|(comercios|locales|tiendas?)( online)? adherid[oa]s?)\.?$/i;

/**
 * Convierte la promo extraída de /promos/<slug> (ver extraerPromo) en Promo.
 * @param {any} x
 */
export function convertir(x) {
  const pr = x.promotion ?? {};
  const tp = x.trigger_params ?? {};
  const filas = (x.card?.content?.row ?? []).map((r) => (r.text ?? '').trim());
  const comercio = filas[0] || (pr.title ?? '').trim();
  const titulo = filas[1] || sinHtml(pr.description);
  const cuotasLista = (tp.installments?.length ? tp.installments : Array.isArray(x.installments) ? x.installments : [])
    .filter((c) => c.type === 'sin_interes' && c.number > 1)
    .map((c) => c.number);
  const cuotas = cuotasLista.length ? Math.max(...cuotasLista) : leerCuotas(titulo);

  let tope = null;
  if (tp.cap_amount_period > 0) tope = { monto: tp.cap_amount_period, frecuencia: FRECUENCIA[tp.cap_period] ?? (tp.cap_period || null) };
  else if (tp.cap_transaction > 0) tope = { monto: tp.cap_transaction, frecuencia: 'Por compra' };

  const legales = sinHtml(x.tyc);
  const bancos = inferirBancos(pr.slug ?? '', pr.short_description ?? '', legales.slice(0, 1500));
  const donde = (pr.where ?? '').trim();
  const pesos = (n) => `$${Number(n).toLocaleString('es-AR')}`;
  const condiciones = [
    donde && !GENERICO.test(donde) && donde.toLowerCase() !== comercio.toLowerCase() ? `Dónde: ${donde}.` : '',
    tp.min_amount > 0 ? `Compra mínima ${pesos(tp.min_amount)}.` : '',
    tope && tp.cap_type === 'bank' ? 'Tope por banco.' : '',
    tope && tp.cap_type === 'user' ? 'Tope por persona.' : '',
    bancos.length ? `Bancos: ${bancos.join(', ')}.` : '',
    pr.daily_start_time && pr.daily_stop_time && !(pr.daily_start_time.startsWith('00:00') && pr.daily_stop_time.startsWith('23:59'))
      ? `Horario: ${pr.daily_start_time.slice(0, 5)} a ${pr.daily_stop_time.slice(0, 5)}.` : '',
  ].filter(Boolean).join(' ');

  return {
    id: `modo:${pr.slug}`,
    entidad: 'modo',
    comercio,
    rubro: inferirRubro((x.meta?.search_tags ?? []).filter((t) => !/^SEG_|^LISTA_/.test(t)).join(' '), comercio),
    titulo,
    descuentoPct: x.card?.type === 'installments' ? null : leerPorcentaje(titulo),
    cuotas: cuotas || null,
    tope,
    dias: leerDias(pr.days_of_week),
    desde: pr.start_date ?? null,
    hasta: pr.stop_date ?? null,
    medios: leerMedios(x),
    condiciones,
    url: `${WEB}/${pr.slug}`,
    fuente: 'modo',
    meta: { slug: pr.slug, uuid: pr.id ?? null, bancos, revisadaEl: hoyAR(), ...(x.card?.content?.image?.primary_image ? { logo: x.card?.content?.image?.primary_image } : {}) },
  };
}

// ---------------------------------------------------------------- slugs y prioridades

const MESES = { ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agos: 8, agosto: 8, sep: 9, sept: 9, set: 9, septiembre: 9, oct: 10, octubre: 10, nov: 11, noviembre: 11, dic: 12, dici: 12, diciembre: 12 };
const RE_MES = /(?:^|[-_]|\d)(enero|febrero|marzo|abril|mayo|junio|julio|agosto|agos|septiembre|sept|octubre|noviembre|diciembre|dici|ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)-?(\d{2})(?=$|[-_])/g;

/** Mes aproximado de la promo según el slug ("…-dic26" -> 202612, "2611-…" -> 202611); null si no dice. */
export function mesDelSlug(slug = '') {
  const p = /^(\d{2})(\d{2})-/.exec(slug);
  if (p && +p[2] >= 1 && +p[2] <= 12) return (2000 + +p[1]) * 100 + +p[2];
  const m = [...slug.matchAll(RE_MES)].pop();
  if (m) return (2000 + +m[2]) * 100 + MESES[m[1]];
  const q = /-(20\d{2})-(\d{2})$|-(\d{2})(\d{2})$/.exec(slug); // "…-2026-12", "…-2612"
  if (q) {
    const anio = q[1] ? +q[1] : 2000 + +q[3];
    const mes = +(q[2] ?? q[4]);
    if (mes >= 1 && mes <= 12) return anio * 100 + mes;
  }
  return null;
}

export function slugsDelSitemap(xml = '') {
  const slugs = [];
  for (const m of xml.matchAll(/<loc>\s*https?:\/\/(?:www\.)?modo\.com\.ar\/promos\/([^<\s/?#]+)\s*<\/loc>/g)) slugs.push(m[1]);
  return [...new Set(slugs)];
}

const diasEntre = (a, b) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;

/**
 * Decide qué slugs pedir. Devuelve { cola, reusar, pendientes } (cola ya ordenada por prioridad).
 *   0 destacadas que no tenemos, 1 nuevas recientes (o sin fecha), 2 vigentes para revisar,
 *   3 nuevas viejas (slug de hace más de 6 meses), 4 vencidas hace poco (por si las extendieron).
 */
export function planificar({ slugs, destacadas = new Set(), anteriores = new Map(), vistos = {}, hoy = hoyAR() }) {
  const porSlug = new Map();
  for (const p of anteriores.values()) if (p.meta?.slug) porSlug.set(p.meta.slug, p);
  const mesHoy = +hoy.slice(0, 4) * 100 + +hoy.slice(5, 7);
  const haceSeis = mesHoy - (+hoy.slice(5, 7) > 6 ? 6 : 94); // 202612 -> 202606, 202603 -> 202509
  const cola = [];
  const reusar = [];
  for (const slug of slugs) {
    const vieja = porSlug.get(slug);
    const mes = mesDelSlug(slug) ?? mesHoy;
    if (vieja && !(vieja.hasta && vieja.hasta < hoy)) {
      const revisada = vieja.meta?.revisadaEl ?? vieja.verificadaEl?.slice(0, 10);
      reusar.push(vieja);
      if (!revisada || diasEntre(revisada, hoy) >= DIAS_REVISION) cola.push({ slug, prioridad: 2, mes });
      continue;
    }
    const v = vistos[slug];
    if (v) {
      if (v.estado === 'vencida' && v.hasta && diasEntre(v.hasta, hoy) <= 45 && diasEntre(v.el, hoy) >= DIAS_REVISION) {
        cola.push({ slug, prioridad: 4, mes });
      }
      continue;
    }
    cola.push({ slug, prioridad: destacadas.has(slug) ? 0 : mes >= haceSeis ? 1 : 3, mes });
  }
  cola.sort((a, b) => a.prioridad - b.prioridad || b.mes - a.mes);
  return { cola, reusar };
}

// ---------------------------------------------------------------- red y memoria

export async function getTexto(url, { reintentos = 2, timeoutMs = 20000 } = {}) {
  let ultimoError;
  for (let intento = 0; intento <= reintentos; intento++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xml' }, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
      return await res.text();
    } catch (e) {
      ultimoError = e;
      if (intento < reintentos) await esperar(2000 * (intento + 1));
    }
  }
  throw ultimoError;
}

export const ARCHIVO_VISTOS = join(dirname(ARCHIVO), 'modo-vistos.json');

function cargarVistos(archivo) {
  try { return JSON.parse(readFileSync(archivo, 'utf8')); } catch { return {}; }
}
function guardarVistos(archivo, vistos) {
  mkdirSync(dirname(archivo), { recursive: true });
  writeFileSync(archivo, JSON.stringify(vistos));
}

/**
 * @param {{maxPaginas?: number, maxDetalles?: number, anteriores?: Map<string, any>, log?: Function,
 *          archivoVistos?: string|null, hoy?: string}} op
 * `maxPaginas` (modo rápido) limita a maxPaginas * 50 páginas de detalle.
 * `archivoVistos` = null para no leer ni escribir la memoria de slugs vencidos.
 */
export async function leer({ maxPaginas = Infinity, maxDetalles = 1000, anteriores = new Map(), log = () => {}, archivoVistos = ARCHIVO_VISTOS, hoy = hoyAR() } = {}) {
  const limite = Math.min(maxDetalles, maxPaginas * POR_PAGINA);
  const slugs = slugsDelSitemap(await getTexto(`${WEB}/sitemap.xml`));
  if (!slugs.length) throw new Error('MODO: el sitemap de promos vino vacío');
  await esperar(info.pausaMs);
  let destacadas = new Set();
  try {
    destacadas = new Set(slugsDelSitemap(await getTexto(`${WEB}/sitemap-ai.xml`)));
  } catch (e) {
    log(`  modo: no pude leer las destacadas (${e.message}); sigo igual`);
  }

  const vistos = archivoVistos ? cargarVistos(archivoVistos) : {};
  const enSitemap = new Set(slugs);
  for (const s of Object.keys(vistos)) if (!enSitemap.has(s)) delete vistos[s]; // ya no publicadas
  const { cola, reusar } = planificar({ slugs, destacadas, anteriores, vistos, hoy });
  const nuevasPendientes = cola.filter((c) => c.prioridad !== 2 && c.prioridad !== 4).length;
  log(`  modo: ${slugs.length} slugs en el sitemap, ${reusar.length} vigentes conocidas, ${Object.keys(vistos).length} vencidas recordadas, ${cola.length} por pedir (pido hasta ${limite})`);

  const promos = new Map(reusar.map((p) => [p.meta.slug, (({ verificadaEl, creadaEl, huella, ...resto }) => resto)(p)]));
  let pedidos = 0;
  let fallas = 0;
  let nuevasHechas = 0;
  for (const item of cola.slice(0, limite)) {
    await esperar(info.pausaMs);
    try {
      const x = extraerPromo(await getTexto(`${WEB}/${item.slug}`));
      pedidos++;
      if (!x) {
        vistos[item.slug] = { estado: 'muerta', el: hoy };
        promos.delete(item.slug);
      } else {
        const p = convertir(x);
        p.meta.revisadaEl = hoy;
        if (p.hasta && p.hasta < hoy) {
          vistos[item.slug] = { estado: 'vencida', hasta: p.hasta, el: hoy };
          promos.delete(item.slug);
        } else {
          delete vistos[item.slug];
          promos.set(item.slug, p);
        }
      }
      if (item.prioridad !== 2 && item.prioridad !== 4) nuevasHechas++;
    } catch (e) {
      fallas++;
      log(`  modo: no pude leer ${item.slug}: ${e.message}`);
    }
    if (pedidos % 100 === 0 && pedidos) {
      log(`  modo: ${pedidos}/${Math.min(limite, cola.length)} páginas (${promos.size} vigentes)`);
      if (archivoVistos) guardarVistos(archivoVistos, vistos);
    }
  }
  if (archivoVistos) guardarVistos(archivoVistos, vistos);
  const quedan = nuevasPendientes - nuevasHechas;
  if (quedan > 0) log(`  modo: quedan ${quedan} slugs sin mirar; siguen en las próximas corridas`);
  return { promos: [...promos.values()], completa: quedan <= 0 && fallas === 0 };
}
