// Fuente: Prex Argentina (prexcard.com.ar/promociones). Next.js: el listado viene embebido en
// __NEXT_DATA__ (promotionsData, ≈ 20 entradas) y cada promo tiene su página con el texto y los
// términos (/promociones/<name>), de donde salen vigencia y tope. robots.txt permite todo.
// Una corrida completa: 1 listado + 1 pedido por promo con descuento (≈ 15 pedidos, < 1 min).
import { esperar } from './http.js';
import { leerPorcentaje, leerCuotas, montoONull } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { diasDesdeTexto, fechaDMY, normalizar } from '../texto.js';

const WEB = 'https://www.prexcard.com.ar/promociones';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'prex', entidad: 'prex', nombre: 'Prex', pausaMs: 1_000 };

async function getHTML(url, { reintentos = 2, timeoutMs = 20000 } = {}) {
  let ultimoError;
  for (let intento = 0; intento <= reintentos; intento++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
      return await res.text();
    } catch (e) {
      ultimoError = e;
      if (intento < reintentos) await esperar(2000 * (intento + 1));
    }
  }
  throw ultimoError;
}

/** pageProps de una página Next.js. */
export function datosDesdeHtml(html) {
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error('Prex: la página no trae __NEXT_DATA__');
  return JSON.parse(m[1])?.props?.pageProps ?? {};
}

export const sinHtml = (s = '') =>
  String(s ?? '')
    .replace(/<\/(p|h\d|li)>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

/** Comercio a partir del título ("... en Sony Store", "... con Cabify", "App YPF"); si no, el slug. */
export function comercioDesdeTitulo(titulo = '', slug = '') {
  const t = titulo.replace(/\s+/g, ' ').trim();
  // Nombre: palabras con mayúscula (o "e-Learning"), unidas por "de", "del", "al" o "la".
  const pal = "(?:[A-ZÁÉÍÓÚÑ]|e-)[\\w'&.áéíóúñ-]*";
  const nombre = `(${pal}(?: (?:(?:de|del|al|la) )?${pal})*)`;
  const patrones = [
    new RegExp(`\\bApp ${nombre}`),
    new RegExp(`\\ben ${nombre}`),
    new RegExp(`\\bcon (?!Prex\\b)${nombre}`),
    new RegExp(`\\bde ${nombre}`),
    new RegExp(`\\s${nombre}[!.]?$`), // "... compra de millas Smiles!"
  ];
  for (const re of patrones) {
    const m = re.exec(t);
    if (m && !/^(Prex|OFF)$/i.test(m[1])) return m[1].replace(/ (con|pagando)$/i, '').trim();
  }
  return slug.split('-')[0].replace(/^\w/, (c) => c.toUpperCase());
}

const FRECUENCIAS = [
  [/por d[ií]a/i, 'Diario'], [/por semana|semanal/i, 'Semanal'], [/por mes|mensual/i, 'Mensual'],
  [/por viaje|por transacci[oó]n|por compra|por operaci[oó]n/i, 'Por compra'],
  [/toda la promoci[oó]n|por vigencia|por usuario/i, 'Por vigencia'],
];

/** "Tope de reintegro: $ 6.000 por semana por usuario" -> { monto: 6000, frecuencia: 'Semanal' } */
export function leerTope(texto = '') {
  const m = /tope[^$]{0,60}\$\s*([\d.]+)([^.]{0,60})/i.exec(texto);
  if (!m) return null;
  const monto = montoONull(m[1].replace(/\./g, ''));
  if (!monto) return null;
  const resto = `${m[0]}`;
  return { monto, frecuencia: FRECUENCIAS.find(([re]) => re.test(resto))?.[1] ?? null };
}

/** "desde el 28/09/2026 hasta el 31/12/2026" -> { desde, hasta } */
export function leerVigencia(texto = '') {
  const m = /desde el (\d{1,2}\/\d{1,2}\/\d{2,4})[^0-9]{1,40}?hasta el (\d{1,2}\/\d{1,2}\/\d{2,4})/i.exec(texto);
  if (m) return { desde: fechaDMY(m[1]), hasta: fechaDMY(m[2]) };
  const h = /hasta el (\d{1,2}\/\d{1,2}\/\d{2,4})/i.exec(texto);
  return { desde: null, hasta: h ? fechaDMY(h[1]) : null };
}

/**
 * Convierte una entrada del listado (+ su detalle, si se pudo leer) en Promo.
 * @param {object} x entrada de promotionsData
 * @param {{description?: string}|null} [detalle] currentBenefit de /promociones/<name>
 */
export function convertir(x, detalle = null) {
  const titulo = String(x.promotion_title ?? '').replace(/\s+/g, ' ').trim();
  const texto = sinHtml(detalle?.description);
  const [resumen, terminos = ''] = texto.split(/T[ée]rminos y Condiciones/i);
  const comercio = comercioDesdeTitulo(titulo, x.name);
  const etiqueta = String(x.promotion_description ?? '').trim();
  const vig = leerVigencia(terminos || texto);
  const medios = ['prepaga', 'mastercard'];
  if (/tarjetas? de cr[eé]dito|cr[eé]dito prex/i.test(texto)) medios.push('credito');
  return {
    id: `prex:${x.id}`,
    entidad: 'prex',
    comercio,
    // El texto largo no se usa para el rubro: da falsos positivos ("español" contiene "spa").
    rubro: inferirRubro(comercio, titulo),
    titulo,
    descuentoPct: leerPorcentaje(titulo),
    cuotas: leerCuotas(titulo),
    tope: leerTope(texto),
    // La etiqueta corta dice "Lunes", "Todos los días"... (si trae una fecha puntual, no son días fijos).
    dias: /\d/.test(etiqueta) ? [] : diasDesdeTexto(etiqueta),
    desde: vig.desde,
    hasta: vig.hasta,
    medios,
    condiciones: [etiqueta, resumen?.trim()]
      .filter(Boolean)
      .map((t) => (/[.!?:]$/.test(t) ? t : `${t}.`))
      .join(' ')
      .slice(0, 600),
    url: `${WEB}/${x.name}`,
    fuente: 'prex',
  };
}

/** Las entradas sin % (transferencias, retiros sin comisión, regalos) no son descuentos. */
export const esDescuento = (x) => leerPorcentaje(x.promotion_title ?? '') !== null;

/**
 * @param {{maxPaginas?: number, anteriores?: Map<string, any>, log?: Function}} op
 * `maxPaginas` limita los detalles pedidos (si es 0, solo el listado).
 * `anteriores` no se usa: son pocas promos y el detalle es lo que trae vigencia y tope.
 */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {} } = {}) {
  void anteriores;
  const lista = datosDesdeHtml(await getHTML(WEB)).promotionsData;
  if (!Array.isArray(lista)) throw new Error('Prex: no encontré promotionsData');
  const hoy = new Date().toISOString().slice(0, 10);
  const vigentes = lista.filter((x) => x.approved !== 0 && x.is_promotion !== 0 && (!x.publication_end || x.publication_end >= hoy) && esDescuento(x));

  const promos = [];
  let fallas = 0;
  for (const [i, x] of vigentes.entries()) {
    let detalle = null;
    if (i < maxPaginas) {
      await esperar(info.pausaMs);
      try {
        detalle = datosDesdeHtml(await getHTML(`${WEB}/${encodeURIComponent(x.name)}`)).currentBenefit ?? null;
      } catch (e) {
        fallas++;
        log(`  prex: no pude leer el detalle de ${x.name}: ${e.message}`);
      }
    }
    promos.push(convertir(x, detalle));
  }
  log(`  prex: ${lista.length} entradas, ${promos.length} promos con descuento`);
  return { promos, completa: fallas === 0 && vigentes.length <= maxPaginas };
}
