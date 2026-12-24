// Fuente: Banco Macro (macro.com.ar/beneficios). El buscador oficial del banco no tiene API
// propia: arma el listado con la API pública de MODO/Play Digital ("rewards-handler"), filtrada
// por el id de banco de Macro (lo publica la misma página en `urlServicios`). Sin login ni tokens.
// robots.txt de macro.com.ar permite /beneficios; rewards-handler.playdigital.com.ar no tiene
// robots.txt (404). El listado trae comercio, %, cuotas, tope, días, vigencia, segmento y
// medios; no hace falta pedir detalle. ~2800-3800 promos en UN pedido
// (página de hasta 5000, ~6 MB, unos segundos).
import { getJSON, esperar } from './http.js';
import { leerPorcentaje, leerCuotas, montoONull } from './comun.js';
import { inferirRubro } from '../modelo.js';

const BANCO = '6a089c91-a7d3-4199-a578-2132a3733f69';
const BASE = 'https://rewards-handler.playdigital.com.ar/slots';
const WEB = 'https://www.macro.com.ar/beneficios/Detalle';
// La paginación de la API no tiene orden estable: leyendo de a 500 se repiten ~10 % de las promos
// y otras tantas no aparecen nunca. Por eso pedimos todo en una sola página grande.
const TAM = 5000;

export const info = { id: 'macro', entidad: 'macro', nombre: 'Macro', pausaMs: 1_000 };

/** Rubros de MODO (map-handler.playdigital.com.ar/categories) -> texto que entiende inferirRubro. */
const RUBRO_POR_CATEGORIA = {
  1: 'supermercado', 2: 'gastronomia', 3: 'indumentaria', 4: 'farmacia', 5: 'combustible',
  6: 'deporte', 7: 'hogar', 8: 'vehiculo', 10: 'electro', 11: 'ferreteria', 12: 'mascota',
  13: 'libreria', 14: 'turismo', 15: '',
};

const LETRAS = { L: 1, M: 2, X: 3, J: 4, V: 5, S: 6, D: 7 };

/** "LMXJVSD" / "VS" -> [1..7]; todos -> [] */
export function leerDias(s = '') {
  const dias = [...new Set([...String(s ?? '').toUpperCase()].map((l) => LETRAS[l]).filter(Boolean))].sort((a, b) => a - b);
  return dias.length === 7 ? [] : dias;
}

/** '2027-01-01T02:59:59.999Z' -> '2026-12-31' (fecha en Argentina, UTC-3). */
export function fechaAR(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t - 3 * 3_600_000).toISOString().slice(0, 10);
}

const ORDEN_MEDIOS = ['qr-modo', 'nfc', 'online', 'credito', 'debito', 'visa', 'mastercard', 'amex', 'cabal'];
const MARCAS = { visa: 'visa', master: 'mastercard', maestro: 'mastercard', american_express: 'amex', cabal: 'cabal' };

function medios(x) {
  const m = new Set();
  const flujo = String(x.payment_flow ?? '').split(',').map((s) => s.trim());
  if (flujo.includes('instore')) m.add('qr-modo');
  if (flujo.some((f) => f.includes('nfc'))) m.add('nfc');
  if (flujo.includes('online')) m.add('online');
  if (x.credit_list?.length) m.add('credito');
  if (x.debit_list?.length) m.add('debito');
  for (const t of [...(x.credit_list ?? []), ...(x.debit_list ?? [])]) if (MARCAS[t]) m.add(MARCAS[t]);
  // Orden fijo: la API devuelve las marcas en cualquier orden y eso cambiaría la huella.
  return [...m].sort((a, b) => ORDEN_MEDIOS.indexOf(a) - ORDEN_MEDIOS.indexOf(b));
}

const fila = (x, i) => String(x.content?.row?.[i]?.text ?? '').trim();
const GENERICO = /^(comercios? adheridos?|consult[aá].*|\.?)$/i;

function comercioDe(x) {
  const r0 = fila(x, 0);
  if (r0 && !GENERICO.test(r0)) return r0;
  return String(x.title ?? '')
    .replace(/^\s*\d{1,3}\s*%\s*(de \w+\s*)?en\s+/i, '')
    .replace(/\s+con\s+modo\b.*$/i, '')
    .replace(/\s+nivel\s+\d.*$/i, '')
    .trim();
}

/** Segmento a quien va dirigida ("Macro Selecta", "Macro Platinum"...); vacío si es para todos. */
function segmento(x) {
  const s = fila(x, 5);
  if (!s || /^(\.|\d+|bancos adheridos|modo|(banco )?macro)$/i.test(s)) return '';
  if (/^[A-Z]{3,}$/.test(s) && !/macro/i.test(s)) return ''; // "BBVA": dato mal cargado
  return s;
}

export function convertir(x) {
  const texto = fila(x, 1) || String(x.title ?? '').trim();
  const comercio = comercioDe(x);
  const cat = x.categories_whitelist?.categories?.[0]?.map_category;
  const tope = montoONull(fila(x, 4));
  const nivel = /nivel\s*(\d)/i.exec(`${texto} ${x.title ?? ''}`)?.[1];
  const seg = segmento(x);
  const donde = String(x.where ?? '').trim();
  return {
    id: `macro:${x.promo_id}`,
    entidad: 'macro',
    comercio,
    rubro: inferirRubro(RUBRO_POR_CATEGORIA[cat] ?? '', comercio, x.search_tags),
    titulo: texto,
    descuentoPct: leerPorcentaje(texto),
    cuotas: leerCuotas(texto),
    tope: tope ? { monto: tope, frecuencia: null } : null,
    dias: leerDias(x.days_of_week),
    desde: fechaAR(x.start_date),
    hasta: fechaAR(x.stop_date),
    medios: medios(x),
    condiciones: [
      seg ? `Exclusivo ${seg}.` : '',
      nivel ? `Para clientes Nivel ${nivel} de Niveles y Recompensas.` : '',
      'Pagando con MODO desde la app Macro.',
      donde && donde !== comercio && !GENERICO.test(donde) ? `${donde}.` : '',
    ].filter(Boolean).join(' '),
    url: `${WEB}?id=${encodeURIComponent(x.promo_id)}`,
    fuente: 'macro',
    ...(x.content?.image?.primary_image ? { meta: { logo: x.content.image.primary_image } } : {}),
  };
}

/**
 * @param {{maxPaginas?: number, anteriores?: Map<string, any>, log?: Function}} op
 * `anteriores` no se usa: el listado ya trae todo.
 */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {} } = {}) {
  void anteriores;
  const promos = new Map();
  let totalPaginas = Infinity;
  let leidas = 0;
  let total = 0;
  for (let page = 1; page <= totalPaginas && page <= maxPaginas; page++) {
    if (page > 1) await esperar(info.pausaMs);
    const url = `${BASE}?slots=web-banco-hub-promos_corriendo&source=web_bank&banks=${BANCO}&origin=web_bank&slot_info=false&fcalcstatus=running&limit=${TAM}&page=${page}`;
    const j = await getJSON(url, { timeoutMs: 120_000 });
    if (!Array.isArray(j?.data?.cards)) throw new Error(`Macro respondió algo raro en la página ${page}`);
    totalPaginas = j.metadata?.pagination?.total_pages ?? page;
    total = j.metadata?.pagination?.total_results ?? 0;
    leidas = page;
    for (const x of j.data.cards) {
      if (!x.promo_id) continue;
      const p = convertir(x);
      promos.set(p.id, p);
    }
    log(`  macro: página ${page}/${totalPaginas} (${promos.size} promos)`);
    if (!j.data.cards.length) break;
  }
  // Si faltan promos (p. ej. porque hubo que paginar y el orden cambió), no es una lectura completa.
  const completa = leidas >= totalPaginas && promos.size >= total;
  if (!completa) log(`  macro: lectura parcial (${promos.size} de ${total})`);
  return { promos: [...promos.values()], completa };
}
