// Fuente: Naranja X (naranjax.com/promociones, la misma API pública "promotions-site-bff" que usa
// su buscador). robots.txt de www.naranjax.com solo tiene reglas para bots con nombre y no cubre
// public-promotions.apinaranja.com (que no publica robots.txt).
// El buscador es POST /binder/filter y exige al menos una categoría, así que se recorre categoría
// por categoría (las activas salen de /data-for-filter), 50 comercios por página (más da 400).
// Cada comercio ("binder") trae varios planes: cada plan es una promo. La API corta en 10.000
// resultados por consulta (Moda y accesorios los pasa), así que esas categorías se parten por plan
// de cuotas y por descuento. Una corrida completa son ~750 pedidos con 1 s de pausa (≈ 15 min).
import { createHash } from 'node:crypto';
import { getJSON, esperar } from './http.js';
import { leerPorcentaje, leerCuotas, montoONull } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { fechaDMY } from '../texto.js';
import { codigoNaranja } from '../../public/historial.js';

const BASE = 'https://public-promotions.apinaranja.com/promotions-site-bff/api';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';
const TAM = 50;
const TOPE_API = 10_000; // la API no devuelve resultados más allá de este número

export const info = { id: 'naranjax', entidad: 'naranjax', nombre: 'Naranja X', pausaMs: 1_000 };

/** El buscador es POST (sin cookies ni tokens): mismo User-Agent y reintentos que getJSON. */
async function postJSON(url, cuerpo, { reintentos = 2, timeoutMs = 20000 } = {}) {
  let ultimoError;
  for (let intento = 0; intento <= reintentos; intento++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': UA, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
      return await res.json();
    } catch (e) {
      ultimoError = e;
      if (intento < reintentos) await esperar(2000 * (intento + 1));
    }
  }
  throw ultimoError;
}

/** Categoría de Naranja X -> texto que entiende inferirRubro. */
const RUBRO_POR_CATEGORIA = {
  SUPERMERCADOS: 'supermercado', ALIMENTOS: 'supermercado', GASTRONOMIA: 'gastronomia',
  COMBUSTIBLE: 'combustible', SALUD_Y_BIENESTAR: 'farmacia', MODA_Y_ACCESORIOS: 'indumentaria',
  DEPORTES: 'deporte', ELECTRO_Y_TECNOLOGIA: 'electro', HOGAR_Y_DECO: 'hogar', CONSTRUCCION: 'ferreteria',
  AUTOS_Y_MOTOS: 'vehiculo', VIAJES_Y_TURISMO: 'viaje', ENTRETENIMIENTO: 'entretenimiento',
  EDUCACION: 'educacion', LIBRERIAS: 'libreria', JUGUETERIA: 'jugueteria', MASCOTAS: 'mascota',
  // 'transporte' contiene 'sport' y inferirRubro lo manda a indumentaria: se usa 'movilidad'.
  TRANSPORTES: 'movilidad', SERVICIOS: 'servicio', OTROS: '',
};

const MEDIOS = {
  credito: 'credito', debito: 'debito', dinero: 'dinero-en-cuenta', visa: 'visa', master: 'mastercard',
  amex: 'amex', cuotas_sin_tarjeta: 'cuotas-sin-tarjeta', frascos: 'frascos',
};
const CAPTURA = { nfc: 'nfc', qr: 'qr', app: 'app' };

const FRECUENCIA = [
  [/por d[ií]a/i, 'Diario'], [/por semana/i, 'Semanal'], [/por mes/i, 'Mensual'],
  [/por transacci[oó]n|por compra/i, 'Por compra'], [/por vigencia|por promoci[oó]n/i, 'Por vigencia'],
];

/** "$ 9.500, por persona, por semana" -> { monto: 9500, frecuencia: 'Semanal' }; "Sin tope" -> null */
export function leerTope(texto = '') {
  if (!texto || /sin tope/i.test(texto)) return null;
  const m = /\$\s*([\d.]+)/.exec(texto);
  const monto = m ? montoONull(m[1].replace(/\./g, '')) : null;
  if (!monto) return null;
  return { monto, frecuencia: FRECUENCIA.find(([re]) => re.test(texto))?.[1] ?? null };
}

/** weekdaysApplied (1 = lunes ... 7 = domingo) -> [1..7]; todos -> [] */
export function leerDias(plan) {
  const d = [...new Set((plan.days?.weekdaysApplied ?? []).map(Number).filter((n) => n >= 1 && n <= 7))].sort((a, b) => a - b);
  return d.length === 7 ? [] : d;
}

/** "Plan Zeta" es el plan de 3 cuotas cero interés de Naranja X. */
function cuotasDe(titulo) {
  const c = leerCuotas(titulo);
  if (c) return c;
  return /plan zeta/i.test(titulo) ? 3 : null;
}

const idPlan = (plan) =>
  createHash('sha1')
    .update([plan.title, [...(plan.paymentMethods ?? [])].sort().join(','), plan.ephemeris?.code ?? ''].join('|'))
    .digest('hex')
    .slice(0, 10);

/**
 * Convierte un plan de un comercio de /binder/filter en Promo.
 * @param {object} x comercio ("binder") tal como lo devuelve la API
 * @param {object} [plan] uno de x.plans (si falta, el primero)
 */
export function convertir(x, plan = x.plans?.[0] ?? {}) {
  const comercio = (x.commerceName ?? '').trim();
  const titulo = (plan.title ?? x.title ?? '').trim();
  const tags = x.tags ?? [];
  const tagTope = tags.find((t) => t.type === 'refund')?.description ?? '';
  const descuentoPct = leerPorcentaje(titulo);
  const medios = new Set((plan.paymentMethods ?? []).map((m) => MEDIOS[m.toLowerCase()] ?? m.toLowerCase()));
  for (const c of plan.captureMethods ?? []) if (CAPTURA[c.key]) medios.add(CAPTURA[c.key]);
  const cat = x.category ?? {};
  return {
    id: codigoNaranja(comercio, idPlan(plan)), // x.id no sirve: cambia de un día para el otro
    entidad: 'naranjax',
    comercio,
    rubro: inferirRubro(RUBRO_POR_CATEGORIA[cat.key] ?? cat.name ?? '', cat.subcategory?.name ?? '', comercio),
    titulo,
    descuentoPct,
    cuotas: cuotasDe(titulo),
    // El tope viene a nivel comercio: solo tiene sentido para planes con % de descuento.
    tope: descuentoPct ? leerTope(tagTope) : null,
    dias: leerDias(plan),
    desde: fechaDMY(plan.days?.dateFrom),
    hasta: fechaDMY(plan.days?.dateTo),
    medios: [...medios],
    condiciones: [
      plan.ephemeris?.visible && plan.ephemeris.description ? `Campaña: ${plan.ephemeris.description}` : '',
      plan.days?.type === 3 && plan.days.daysApplied?.length ? `Solo los días ${plan.days.daysApplied.join(', ')}` : '',
      descuentoPct ? tagTope && `Tope: ${tagTope}` : '',
      descuentoPct ? tags.find((t) => t.type === 'accreditation')?.description ?? '' : '',
      tags.find((t) => t.type === 'online')?.description ?? '',
    ]
      .filter(Boolean)
      .map((t) => (/[.!?:]$/.test(t) ? t : `${t}.`))
      .join(' '),
    url: x.fullUrl || `https://www.naranjax.com/promociones/${cat.key ?? ''}/${x.url ?? ''}`,
    fuente: 'naranjax',
    ...(x.logo ? { meta: { logo: x.logo } } : {}),
  };
}

/** Un comercio con sus planes -> promos (sin repetir id). */
export function convertirComercio(x) {
  const out = new Map();
  for (const plan of x.plans ?? []) {
    const p = convertir(x, plan);
    if (!out.has(p.id)) out.set(p.id, p);
  }
  return [...out.values()];
}

/**
 * @param {{maxPaginas?: number, anteriores?: Map<string, any>, log?: Function}} op
 * `maxPaginas` limita las páginas POR CATEGORÍA (50 comercios c/u).
 * `anteriores` no se usa: el listado ya trae todo lo que se muestra.
 */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {} } = {}) {
  void anteriores;
  const filtros = await getJSON(`${BASE}/data-for-filter`);
  const categorias = (filtros?.categories ?? []).filter((c) => c.active).map((c) => c.key);
  if (!categorias.length) throw new Error('Naranja X no devolvió categorías');
  // Para partir categorías que pasan el tope de la API: códigos de plan de cuotas y de descuento.
  const planes = [...new Set((filtros.installments ?? []).flatMap((i) => i.plans ?? []))];
  const descuentos = filtros.discounts?.benefits ?? [];

  const promos = new Map();
  let completa = true;

  /** Lee todas las páginas de un filtro. Devuelve el total que informa la API (o null si falló). */
  async function consultar(filters, etiqueta) {
    let total = Infinity;
    let leidos = 0;
    for (let page = 1; (page - 1) * TAM < Math.min(total, TOPE_API); page++) {
      if (page > maxPaginas) { completa = false; break; }
      await esperar(info.pausaMs);
      let j;
      try {
        j = await postJSON(`${BASE}/binder/filter`, { filters, pageOptions: { page, size: TAM } });
      } catch (e) {
        log(`  naranjax: no pude leer ${etiqueta} página ${page}: ${e.message}`);
        completa = false;
        return null;
      }
      if (!Array.isArray(j?.data)) throw new Error(`Naranja X respondió algo raro en ${etiqueta} página ${page}`);
      total = j.info?.total ?? 0;
      leidos += j.data.length;
      for (const x of j.data) for (const p of convertirComercio(x)) promos.set(p.id, p);
      if (!j.data.length) break;
    }
    if (total !== Infinity && total > 0) log(`  naranjax: ${etiqueta} ${leidos}/${total} comercios (${promos.size} promos)`);
    return total;
  }

  for (const cat of categorias) {
    const total = await consultar({ categories: [{ key: cat }] }, cat);
    if (total === null || total < TOPE_API || maxPaginas < TOPE_API / TAM) continue;
    // La API no pagina más allá de 10.000 resultados: se parte por plan de cuotas y por descuento.
    // Lo que no tenga ni cuotas ni descuento (p. ej. solo "Pagá después") puede quedar afuera.
    log(`  naranjax: ${cat} pasa el tope de ${TOPE_API}; la parto por cuotas y descuentos`);
    for (const v of planes) if ((await consultar({ categories: [{ key: cat }], plans: [v] }, `${cat}/cuotas ${v}`)) >= TOPE_API) completa = false;
    for (const v of descuentos) if ((await consultar({ categories: [{ key: cat }], discounts: [v] }, `${cat}/descuento ${v}`)) >= TOPE_API) completa = false;
  }
  return { promos: [...promos.values()], completa };
}
