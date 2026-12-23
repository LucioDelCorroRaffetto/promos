// Fuente: Banco Galicia (beneficios.galicia.ar, la misma API pública que usa su buscador).
// El listado trae %, días, rubro y vencimiento. El tope y la fecha de inicio están en el
// detalle de cada promo: lo pedimos solo para promos nuevas o que cambiaron, con un máximo
// por corrida, así no le pegamos 3000 veces por día al banco.
import { getJSON, esperar } from './http.js';
import { leerPorcentaje, leerCuotas } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { diasDesdeTexto, fechaDMY } from '../texto.js';

const BASE = 'https://loyalty.bff.bancogalicia.com.ar/api/portal/personalizacion/v1';
const ABREV = { Lu: 1, Ma: 2, Mi: 3, Ju: 4, Vi: 5, Sa: 6, Do: 7 };

export const info = { id: 'galicia', entidad: 'galicia', nombre: 'Galicia', pausaMs: 1_000 };

function mediosDesdeImagenes(imgs = []) {
  const m = new Set();
  for (const i of imgs) {
    const t = i.toLowerCase();
    if (t.includes('visa')) m.add('visa');
    if (t.includes('master')) m.add('mastercard');
    if (t.includes('amex') || t.includes('american')) m.add('amex');
    if (t.includes('debito')) m.add('debito');
    if (t.includes('qr')) m.add('qr-modo');
  }
  return [...m];
}

export function convertirListado(x) {
  const texto = x.promocion ?? '';
  const medios = mediosDesdeImagenes(x.mediosDePago);
  if (x.pagoQR && !medios.includes('qr-modo')) medios.push('qr-modo');
  if (x.pagoNFC) medios.push('nfc');
  return {
    id: `galicia:${x.id}`,
    entidad: 'galicia',
    comercio: (x.titulo ?? '').trim(),
    rubro: inferirRubro(x.subtitulo, x.titulo),
    titulo: texto,
    descuentoPct: leerPorcentaje(texto),
    cuotas: leerCuotas(texto),
    tope: null,
    dias: diasDesdeTexto(x.leyendaDiasAplicacion),
    desde: null,
    hasta: x.fechaHasta ? x.fechaHasta.slice(0, 10) : null,
    medios,
    condiciones: x.leyendaDiasAplicacion && x.leyendaDiasAplicacion !== 'Todos los días' ? x.leyendaDiasAplicacion : '',
    url: `https://beneficios.galicia.ar/promocion/${x.id}`,
    fuente: 'galicia',
    meta: { listaHuella: [texto, x.leyendaDiasAplicacion, x.fechaHasta, x.titulo].join('|'), detalle: false },
  };
}

/** Completa una promo del listado con su detalle. */
export function aplicarDetalle(p, d) {
  const fin = d.financiero ?? {};
  const vig = d.vigencia ?? {};
  const ley = d.leyendas ?? {};
  const dias = (vig.diasAplicacion ?? []).map((a) => ABREV[a]).filter(Boolean);
  const credito = d.tarjetas?.credito?.length > 0;
  const debito = d.tarjetas?.debito?.length > 0;
  const medios = new Set(p.medios);
  if (credito) medios.add('credito');
  if (debito) medios.add('debito');
  if (d.mediosDePago?.qr) medios.add('qr-modo');
  if (d.mediosDePago?.nfc) medios.add('nfc');
  const minimo = fin.compra?.minimo;
  return {
    ...p,
    descuentoPct: fin.porcentajeAhorro || p.descuentoPct,
    cuotas: fin.cuotasSinInteres?.hasta || p.cuotas,
    tope: fin.topeReintegro > 0 ? { monto: fin.topeReintegro, frecuencia: fin.tipoTope ?? null } : null,
    dias: dias.length && dias.length < 7 ? dias.sort((a, b) => a - b) : [],
    desde: fechaDMY(vig.fechaDesde) ?? p.desde,
    hasta: fechaDMY(vig.fechaHasta) ?? p.hasta,
    medios: [...medios],
    condiciones: [
      ley.compra,
      (ley.paga ?? '').replace(/<[^>]+>/g, ''),
      minimo ? `Compra mínima $${minimo}` : '',
      ley.tope,
    ].filter(Boolean).join(' ').trim(),
    meta: { ...p.meta, detalle: true },
  };
}

/**
 * @param {{anteriores?: Map<string, any>, maxDetalles?: number, maxPaginas?: number, log?: Function}} op
 */
export async function leer({ anteriores = new Map(), maxDetalles = 400, maxPaginas = Infinity, log = () => {} } = {}) {
  const TAM = 200;
  const listado = [];
  let total = Infinity;
  for (let page = 1; (page - 1) * TAM < total && page <= maxPaginas; page++) {
    if (page > 1) await esperar(info.pausaMs);
    const j = await getJSON(`${BASE}/promociones/catalogo?page=${page}&pageSize=${TAM}`);
    if (!j?.data?.list) throw new Error(`Galicia respondió algo raro en la página ${page}`);
    total = j.data.totalSize;
    listado.push(...j.data.list);
    log(`  galicia: listado ${listado.length}/${total}`);
  }

  let pedidos = 0;
  const promos = [];
  for (const x of listado) {
    let p = convertirListado(x);
    const vieja = anteriores.get(p.id);
    if (vieja?.meta?.detalle && vieja.meta.listaHuella === p.meta.listaHuella) {
      // No cambió en el listado: reusamos el detalle que ya teníamos.
      const { verificadaEl, creadaEl, huella, ...resto } = vieja;
      p = resto;
    } else if (pedidos < maxDetalles) {
      try {
        await esperar(info.pausaMs);
        const d = await getJSON(`${BASE}/promociones/idPromocion/${x.id}`);
        if (d?.data) p = aplicarDetalle(p, d.data);
        pedidos++;
        if (pedidos % 50 === 0) log(`  galicia: ${pedidos} detalles pedidos`);
      } catch (e) {
        log(`  galicia: no pude leer el detalle de ${x.id}: ${e.message}`);
      }
    }
    promos.push(p);
  }
  const sinDetalle = promos.filter((p) => !p.meta.detalle).length;
  if (sinDetalle) log(`  galicia: ${sinDetalle} promos quedan sin detalle (tope/inicio); se completan en las próximas corridas`);
  return { promos, completa: listado.length >= total };
}
