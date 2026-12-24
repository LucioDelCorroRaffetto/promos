// Fuente: Banco Santander Argentina (santander.com.ar/personas/beneficios, la misma API pública
// "bff-benefits" que usa su buscador). robots.txt no restringe /bff-benefits.
// El listado (/brands) solo trae marcas (~1000, 100 por página); las promos de cada marca salen
// de /brands/<id>. Una misma publicación (p. ej. "20% en locales adheridos") se repite en muchas
// marcas, así que el id de la promo es publicación + marca. Una corrida completa son ~1000 pedidos
// con 1 s de pausa (≈ 20 min).
import { getJSON, esperar } from './http.js';
import { inferirRubro } from '../modelo.js';

const BASE = 'https://www.santander.com.ar/bff-benefits';
const WEB = 'https://www.santander.com.ar/personas/beneficios';
const TAM = 100;

export const info = { id: 'santander', entidad: 'santander', nombre: 'Santander', pausaMs: 1_000 };

/** Categorías de rubro del banco (type=STA) -> texto que entiende inferirRubro. Las demás
 *  (Modo, Sorpresa, Súper Miércoles, Destacado, Exclusiva Visa...) no dicen nada del rubro. */
const RUBRO_POR_CATEGORIA = {
  SUP: 'supermercado', GAS: 'gastronomia', DIN: 'restaurant', FAR: 'farmacia', PER: 'perfumeria',
  CPE: 'belleza', PELU: 'peluqueria', IND: 'indumentaria', DEP: 'deporte', HOG: 'hogar',
  VIA: 'viaje', AUT: 'vehiculo', ESP: 'espectaculo', EDU: 'curso', LIB: 'libreria',
  JUG: 'jugueteria', PET: 'mascota', VAR: '',
};

const DIAS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const FRECUENCIA = { D: 'Diario', S: 'Semanal', M: 'Mensual', V: 'Por vigencia' };

export const sinHtml = (s = '') =>
  String(s ?? '')
    .replace(/<\/p>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\.(?=[A-ZÁÉÍÓÚÑ])/g, '. ') // "App Santander.Beneficio" -> "App Santander. Beneficio"
    .replace(/\s+/g, ' ')
    .trim();

/** monday..sunday (booleanos) -> [1..7]; fullWeek o todos -> [] */
export function leerDias(x) {
  if (x.fullWeek) return [];
  const dias = DIAS.map((d, i) => (x[d] ? i + 1 : 0)).filter(Boolean);
  return dias.length === 7 ? [] : dias;
}

function medios(x) {
  const m = new Set();
  const pago = (x.paymentType?.description ?? '').toLowerCase();
  if (x.paymentType?.code === 'M' || /modo|qr/.test(pago)) m.add('qr-modo');
  if (x.paymentType?.code === 'C' || /nfc|contactless/.test(pago)) m.add('nfc');
  const t = sinHtml(`${x.legal ?? ''} ${x.additionalText ?? ''}`).toLowerCase();
  if (/\bqr\b/.test(t)) m.add('qr-modo');
  if (/\bnfc\b/.test(t)) m.add('nfc');
  if (/cr[eé]dito/.test(t)) m.add('credito');
  if (/d[eé]bito/.test(t)) m.add('debito');
  if (/visa/.test(t) || (x.categories ?? []).some((c) => c.code === 'EXV')) m.add('visa');
  if (/master\s*card/.test(t)) m.add('mastercard');
  if (/american express|amex/.test(t)) m.add('amex');
  return [...m];
}

/**
 * Convierte una publicación de /brands/<id> en Promo.
 * @param {object} x publicación tal como la devuelve la API
 * @param {{id:number|string, name:string}} [marca] marca consultada (si falta, se usa x.brands[0])
 */
export function convertir(x, marca = x.brands?.[0] ?? {}) {
  const marcaId = Number(marca.id);
  const comercio = (marca.name ?? '').trim();
  const titulo = sinHtml(x.texts?.title) || `${x.customerDiscount}% de ahorro`;
  const cat = (x.categories ?? []).find((c) => c.code in RUBRO_POR_CATEGORIA);
  const frec = x.frecuency?.code;
  const tope = x.topAmount > 0 ? { monto: x.topAmount, frecuencia: FRECUENCIA[frec] ?? (frec && frec !== 'N' ? x.frecuency.description : null) } : null;
  const extra = sinHtml(x.additionalText);
  // Programas exclusivos (Sorpresa, Select): se aclaran si el texto extra no los nombra ya.
  const prog = ['SOR', 'SMX', 'SPX', 'EXS', 'SEC'].includes(x.tag?.code) ? x.tag.description.split(' - ').pop() : '';
  const programa = prog && !extra.toLowerCase().includes(prog.toLowerCase()) ? `Programa: ${x.tag.description}` : '';
  return {
    id: `santander:${x.id}-${marcaId}`,
    entidad: 'santander',
    comercio,
    rubro: inferirRubro(cat ? RUBRO_POR_CATEGORIA[cat.code] : '', comercio),
    titulo,
    descuentoPct: x.customerDiscount > 0 ? x.customerDiscount : null,
    cuotas: x.interestFreeFees && x.finalQuote > 0 ? x.finalQuote : null,
    tope,
    dias: leerDias(x),
    desde: x.startDatePublication ? x.startDatePublication.slice(0, 10) : null,
    hasta: x.endDatePublication ? x.endDatePublication.slice(0, 10) : null,
    medios: medios(x),
    condiciones: [sinHtml(x.texts?.description), extra, programa]
      .filter(Boolean)
      .map((t) => (/[.!?:]$/.test(t) ? t : `${t}.`))
      .join(' '),
    url: `${WEB}#/publication?brandId=0${marcaId}&programId=${x.id}`,
    fuente: 'santander',
    ...(marca.desktopMinImage ? { meta: { logo: marca.desktopMinImage } } : {}),
  };
}

/**
 * @param {{maxPaginas?: number, anteriores?: Map<string, any>, log?: Function}} op
 * `maxPaginas` limita las páginas de marcas (100 marcas c/u); cada marca es un pedido más.
 * `anteriores` no se usa: el listado no trae nada que permita saber si una marca cambió.
 */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {} } = {}) {
  void anteriores;
  const marcas = [];
  let total = Infinity;
  for (let page = 1; (page - 1) * TAM < total && page <= maxPaginas; page++) {
    if (page > 1) await esperar(info.pausaMs);
    const j = await getJSON(`${BASE}/brands?limit=${TAM}&page=${page}`);
    if (!Array.isArray(j?.items)) throw new Error(`Santander respondió algo raro en la página ${page} de marcas`);
    total = j.totalItems ?? 0;
    marcas.push(...j.items);
    if (!j.items.length) break;
    log(`  santander: marcas ${marcas.length}/${total}`);
  }

  const promos = new Map();
  let fallas = 0;
  for (const [i, m] of marcas.entries()) {
    await esperar(info.pausaMs);
    try {
      const d = await getJSON(`${BASE}/brands/${m.id}`);
      for (const x of d?.items ?? []) {
        const p = convertir(x, m);
        promos.set(p.id, p);
      }
    } catch (e) {
      fallas++;
      log(`  santander: no pude leer la marca ${m.id} (${m.name}): ${e.message}`);
    }
    if ((i + 1) % 50 === 0) log(`  santander: ${i + 1}/${marcas.length} marcas (${promos.size} promos)`);
  }
  return { promos: [...promos.values()], completa: marcas.length >= total && fallas === 0 };
}
