// Fuente: BBVA Argentina (go.bbva.com.ar, la misma API pública que usa su buscador de beneficios).
// robots.txt pide Crawl-delay: 10 -> esperamos 10 s entre páginas (75 páginas ≈ 12 min).
import { getJSON, esperar } from './http.js';
import { leerPorcentaje, leerCuotas, limpiarComercio, montoONull } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { fechaDMY } from '../texto.js';

const BASE = 'https://go.bbva.com.ar/willgo/fgo/API/v3';

export const info = { id: 'bbva', entidad: 'bbva', nombre: 'BBVA', pausaMs: 10_000 };

/** diasPromo = "0,1,0,0,0,0,0" (lunes primero) -> [2]; null o todos en 1 -> [] */
export function leerDias(diasPromo) {
  if (!diasPromo) return [];
  const flags = String(diasPromo).split(',').map((x) => x.trim() === '1');
  const dias = flags.map((on, i) => (on ? i + 1 : 0)).filter(Boolean);
  return dias.length === 7 ? [] : dias;
}

function medios(grupoTarjeta = '', titulo = '') {
  const g = grupoTarjeta.toLowerCase();
  const m = [];
  if (g.includes('crédito') || g.includes('credito')) m.push('credito');
  if (g.includes('débito') || g.includes('debito')) m.push('debito');
  if (/qr\s*modo/i.test(titulo)) m.push('qr-modo');
  if (/nfc/i.test(titulo)) m.push('nfc');
  return m;
}

export function convertir(x) {
  const titulo = (x.cabecera ?? '').replace(/&amp;/g, '&').trim();
  const comercio = limpiarComercio(titulo) || titulo;
  const sub = (x.subcabecera ?? '').replace(/^[.\s]+/, '');
  const desdeTxt = /desde\s+(\d{2}-\d{2}-\d{4})/i.exec(sub)?.[1];
  const hastaTxt = /hasta\s+(\d{2}-\d{2}-\d{4})/i.exec(sub)?.[1];
  const tope = montoONull(x.montoTope);
  return {
    id: `bbva:${x.id}`,
    entidad: 'bbva',
    comercio,
    rubro: inferirRubro(comercio, titulo),
    titulo,
    descuentoPct: leerPorcentaje(titulo) ?? leerPorcentaje(sub),
    cuotas: leerCuotas(titulo) ?? leerCuotas(sub),
    tope: tope ? { monto: tope, frecuencia: null } : null,
    dias: leerDias(x.diasPromo),
    desde: x.fechaDesde || fechaDMY(desdeTxt),
    hasta: x.fechaHasta || fechaDMY(hastaTxt),
    medios: medios(x.grupoTarjeta, titulo),
    condiciones: [x.grupoTarjeta, sub.replace(/promoci[oó]n v[aá]lida desde.*$/i, '').trim()].filter(Boolean).join('. '),
    url: `https://www.bbva.com.ar/beneficios/beneficio?id=${x.id}`,
    fuente: 'bbva',
  };
}

/** Devuelve todas las promos vigentes publicadas. `maxPaginas` sirve para pruebas rápidas. */
export async function leer({ maxPaginas = Infinity, log = () => {} } = {}) {
  const promos = [];
  let paginas = 1;
  for (let p = 0; p < paginas && p < maxPaginas; p++) {
    if (p > 0) await esperar(info.pausaMs);
    const j = await getJSON(`${BASE}/communications?pager=${p}`);
    if (j.code !== 0 || !Array.isArray(j.data)) throw new Error(`BBVA respondió algo raro en la página ${p}`);
    const total = /paginas:\s*(\d+)/i.exec(j.message ?? '');
    if (total) paginas = Number(total[1]);
    for (const x of j.data) {
      if (x.esCampaniaMadre) continue; // agrupador, no es una promo en sí
      promos.push(convertir(x));
    }
    log(`  bbva: página ${p + 1}/${Math.min(paginas, maxPaginas)} (${promos.length} promos)`);
  }
  return { promos, completa: maxPaginas >= paginas };
}
