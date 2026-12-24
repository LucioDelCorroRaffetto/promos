// Fuente: Ualá (uala.com.ar/promociones). La página es Next.js y trae todas las promos embebidas
// en <script id="__NEXT_DATA__"> (contenido de Contentful): un solo pedido HTML por corrida.
// robots.txt solo prohíbe URLs con query (/*?) y algunas páginas de error: /promociones está permitida.
// Son pocas promos (≈ 10), casi todas de Mastercard para tarjetas prepaga y de crédito Ualá.
import { esperar } from './http.js';
import { leerPorcentaje, leerCuotas, montoONull } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { diasDesdeTexto, normalizar } from '../texto.js';

const WEB = 'https://www.uala.com.ar/promociones';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'uala', entidad: 'uala', nombre: 'Ualá', pausaMs: 1_000 };

/** Categoría de Ualá -> texto para inferirRubro ('' = decide el nombre del comercio). */
const RUBRO_POR_CATEGORIA = {
  combustible: 'combustible', turismo: 'viaje', gastronomia: 'gastronomia', delivery: 'gastronomia',
  transporte: 'movilidad', entretenimiento: 'entretenimiento', supermercados: 'supermercado',
  farmacia: 'farmacia', salud: 'salud', indumentaria: 'indumentaria', moda: 'indumentaria',
  educacion: 'educacion', servicios: 'servicio', hogar: 'hogar', ecommerce: '', retail: '',
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "31 de diciembre de 2026", "Hasta el 31 de julio 2027", "30 de julio del 2027" -> 'YYYY-MM-DD' */
export function fechaTexto(s = '') {
  const m = /(\d{1,2})\s+de\s+([a-záéíóú]+)\s+(?:de[l]?\s+)?(\d{4})/i.exec(String(s ?? ''));
  if (!m) return null;
  const mes = MESES.indexOf(normalizar(m[2]).replace('setiembre', 'septiembre')) + 1;
  if (!mes) return null;
  return `${m[3]}-${String(mes).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** "$80.000 por compra", "$6.000 semanal", "$20.000 por mes", "Sin tope", "-" -> tope */
export function leerTope(s = '') {
  const m = /\$\s*([\d.]+)/.exec(String(s ?? ''));
  const monto = m ? montoONull(m[1].replace(/\./g, '')) : null;
  if (!monto) return null;
  const t = normalizar(s);
  const frecuencia = /por dia|diari/.test(t) ? 'Diario'
    : /semana/.test(t) ? 'Semanal'
    : /por mes|mensual/.test(t) ? 'Mensual'
    : /por compra|por transaccion|por viaje|por pedido/.test(t) ? 'Por compra'
    : null;
  return { monto, frecuencia };
}

const MEDIOS = { 'tarjeta de credito': 'credito', 'tarjeta prepaga': 'prepaga', 'tarjeta de debito': 'debito' };

/** Saca el JSON de __NEXT_DATA__ y devuelve las entradas de promo (fields + sys). */
export function promocionesDesdeHtml(html) {
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error('Ualá: la página no trae __NEXT_DATA__');
  const j = JSON.parse(m[1]);
  const comps = j?.props?.pageProps?.page?.components ?? [];
  const c = comps.find((x) => Array.isArray(x?.promociones));
  if (!c) throw new Error('Ualá: no encontré el listado de promociones en __NEXT_DATA__');
  return c.promociones;
}

/**
 * Convierte una entrada de Contentful (contentType "promotion") en Promo.
 * @param {{sys:{id:string}, fields:object}} x entrada
 * @param {number} [i] índice de PromotionSpecs (una promo puede traer varias variantes)
 */
export function convertir(x, i = 0) {
  const f = x.fields ?? {};
  const s = f.PromotionSpecs?.[i]?.fields ?? {};
  const comercio = (f.brand ?? '').trim();
  const titulo = [s.titularDescuento ?? f.previewTitle ?? '', s.previewDescripcion ?? f.previewDescription ?? '']
    .map((t) => t.trim()).filter(Boolean).join(' ');
  const categoria = (f.PromotionCategory ?? []).map((c) => c.fields?.Category ?? '').find(Boolean) ?? '';
  const cat = normalizar(categoria);
  const medios = new Set((s.promotionPayment ?? []).map((m) => MEDIOS[normalizar(m)] ?? normalizar(m).replace(/\s+/g, '-')));
  // Las tarjetas de Ualá son Mastercard; los textos aclaran Click to Pay, QR, POS Pro, etc.
  if (medios.size) medios.add('mastercard');
  const desc = normalizar(`${s.previewDescripcion ?? ''} ${s.titularDescuento ?? ''}`);
  if (/click to pay/.test(desc)) medios.add('click-to-pay');
  const lugares = s.PromotionPlace ?? [];
  const zona = (s.PromotionDisponibilidad ?? []).map((d) => d.fields?.Location).filter(Boolean).join('; ');
  const legal = s.promotionLegal ?? '';
  const desdeLegal = /desde\s+las?\s+[\d:]+\s*hs?\s+del?\s+(\d{1,2}\s+de\s+[a-záéíóú]+\s+de\s+\d{4})/i.exec(legal);
  return {
    id: `uala:${x.sys?.id}${i ? `-${i + 1}` : ''}`,
    entidad: 'uala',
    comercio,
    // Si la categoría no dice nada (Ecommerce, Retail), la descripción pesa más que el nombre
    // ("Coderhouse" tiene "house" pero la descripción dice "cursos").
    rubro: RUBRO_POR_CATEGORIA[cat] === ''
      ? inferirRubro(s.previewDescripcion ?? '', comercio)
      : inferirRubro(RUBRO_POR_CATEGORIA[cat] ?? categoria, comercio),
    titulo: titulo || `${f.previewTitle ?? ''} ${f.previewDescription ?? ''}`.trim(),
    descuentoPct: leerPorcentaje(s.titularDescuento ?? f.previewTitle ?? ''),
    cuotas: leerCuotas(`${s.titularDescuento ?? ''} ${f.previewTitle ?? ''}`),
    tope: leerTope(s.PromotionCashback),
    dias: diasDesdeTexto((s.PromotionDays ?? []).join(', ')),
    desde: desdeLegal ? fechaTexto(desdeLegal[1]) : null,
    hasta: fechaTexto(s.PromotionDate),
    medios: [...medios],
    condiciones: [
      s.previewDescripcion?.trim(),
      lugares.length ? `Modalidad: ${lugares.join(' y ')}` : '',
      s.PromotionCashDate && /\w/.test(s.PromotionCashDate) ? `Acreditación: ${s.PromotionCashDate.trim()}` : '',
      zona && zona !== 'Todo el país' ? `Válida en: ${zona}` : '',
    ]
      .filter(Boolean)
      .map((t) => (/[.!?:]$/.test(t) ? t : `${t}.`))
      .join(' '),
    url: f.urlDeLaPromocion ? `${WEB}/${f.urlDeLaPromocion}` : WEB,
    fuente: 'uala',
  };
}

/** Todas las variantes de una entrada; se descartan sorteos y lo que no tiene % ni cuotas. */
export function convertirEntrada(x) {
  const n = Math.max(1, x.fields?.PromotionSpecs?.length ?? 0);
  return Array.from({ length: n }, (_, i) => convertir(x, i)).filter((p) => p.descuentoPct || p.cuotas);
}

/**
 * @param {{maxPaginas?: number, anteriores?: Map<string, any>, log?: Function}} op
 * Es una sola página: `maxPaginas` y `anteriores` no se usan.
 */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {} } = {}) {
  void maxPaginas; void anteriores;
  let html;
  for (let intento = 0; ; intento++) {
    try {
      const res = await fetch(WEB, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${WEB}`);
      html = await res.text();
      break;
    } catch (e) {
      if (intento >= 2) throw e;
      await esperar(2000 * (intento + 1));
    }
  }
  const entradas = promocionesDesdeHtml(html);
  const promos = new Map();
  for (const x of entradas) for (const p of convertirEntrada(x)) promos.set(p.id, p);
  log(`  uala: ${entradas.length} entradas, ${promos.size} promos`);
  return { promos: [...promos.values()], completa: true };
}
