// Fuente: BBVA Argentina (go.bbva.com.ar, la misma API pública que usa su buscador de beneficios).
// robots.txt pide Crawl-delay: 10 -> esperamos 10 s entre pedidos.
// El listado no trae rubro, así que lo recorremos por categoría (?rubros=<idRubro>, el mismo filtro que
// usa el buscador de la web) y le ponemos a cada promo el rubro de la categoría donde apareció.
// Costo: 1 pedido de categorías + 1 del total + ~páginas de cada categoría (≈ 90 pedidos ≈ 15 min).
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

export function convertir(x, categoria = null) {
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
    rubro: categoria && typeof categoria === 'object' ? rubroDeCategoria(categoria, comercio, titulo) : inferirRubro(comercio, titulo),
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

// Categorías de BBVA (GET /rubros/filtro?filtro_padre=true) -> id de RUBROS.
// generica: la categoría mezcla de todo; primero probamos con el nombre del comercio y, si no
// encaja, usamos `rubro` como respaldo.
export const CATEGORIAS = {
  13: { rubro: 'viajes' }, //               Viajes
  3: { rubro: 'gastronomia' }, //           Gastronomía
  4: { rubro: 'entretenimiento' }, //       Entretenimiento
  170: { rubro: 'indumentaria' }, //        Moda
  173: { rubro: 'hogar' }, //               Hogar y Deco
  192: { rubro: 'hogar' }, //               Electro y Tecnología
  184: { rubro: 'indumentaria' }, //        Deportes (casi todo tiendas de deporte)
  8: { rubro: 'belleza' }, //               Belleza
  175: { rubro: 'educacion' }, //           Jugueterías
  174: { rubro: 'transporte' }, //          Automotores
  195: { rubro: 'shopping', generica: true }, //    Regalos
  27: { rubro: 'shopping', generica: true }, //     Shopping
  26: { rubro: 'servicios', generica: true }, // Otros comercios y servicios
};

/** {idRubro, nombre} de BBVA -> { rubro, generica } (categorías nuevas: se adivina por su nombre). */
export function mapearCategoria(cat) {
  const conocida = CATEGORIAS[cat.idRubro];
  if (conocida) return { rubro: conocida.rubro, generica: !!conocida.generica };
  const rubro = inferirRubro(cat.nombre ?? '');
  return { rubro, generica: rubro === 'otros' };
}

/** Rubro final de una promo que apareció en la categoría `cat`. */
export function rubroDeCategoria(cat, comercio = '', titulo = '') {
  const m = mapearCategoria(cat);
  if (!m.generica) return m.rubro;
  const porNombre = inferirRubro(comercio, titulo);
  return porNombre !== 'otros' ? porNombre : m.rubro;
}

const RE_PAGINAS = /paginas:\s*(\d+)/i;
const RE_TOTAL = /comunicaciones:\s*(\d+)/i;

/**
 * Devuelve todas las promos vigentes publicadas, con el rubro que les da BBVA.
 * `maxPaginas` = tope de páginas de listado en toda la corrida (para pruebas rápidas).
 * `pedir`/`pausa` se pueden reemplazar en los tests (sin red).
 */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {}, pedir = getJSON, pausa = () => esperar(info.pausaMs) } = {}) {
  let pedidos = 0;
  const get = async (ruta) => {
    if (pedidos++ > 0) await pausa();
    return pedir(`${BASE}${ruta}`);
  };

  let categorias = null;
  try {
    const r = await get('/rubros/filtro?filtro_padre=true');
    if (Array.isArray(r?.rubros) && r.rubros.length) categorias = r.rubros;
  } catch (e) {
    log(`  bbva: no pude leer las categorías (${e.message}); sigo sin rubros oficiales`);
  }
  if (!categorias) return leerSinCategorias({ maxPaginas, log, get });

  // Primero las categorías específicas, al final las que mezclan de todo.
  categorias = [...categorias].sort((a, b) => mapearCategoria(a).generica - mapearCategoria(b).generica || (a.orden ?? 0) - (b.orden ?? 0));

  const porId = new Map(); // id crudo -> { x, cat }
  let paginasLeidas = 0;
  let cortada = false;
  for (const cat of categorias) {
    let paginas = 1;
    for (let p = 0; p < paginas; p++) {
      if (paginasLeidas >= maxPaginas) { cortada = true; break; }
      const j = await get(`/communications?pager=${p}&rubros=${cat.idRubro}`);
      paginasLeidas++;
      if (j.code !== 0 || !Array.isArray(j.data)) throw new Error(`BBVA respondió algo raro en ${cat.nombre} página ${p}`);
      const total = RE_PAGINAS.exec(j.message ?? '');
      if (total) paginas = Number(total[1]);
      for (const x of j.data) {
        if (x.esCampaniaMadre) continue; // agrupador, no es una promo en sí
        const ya = porId.get(x.id);
        // Si aparece en varias, gana la primera categoría específica.
        if (!ya || (mapearCategoria(ya.cat).generica && !mapearCategoria(cat).generica)) porId.set(x.id, { x, cat });
      }
      log(`  bbva: ${cat.nombre} ${p + 1}/${paginas} (${porId.size} promos)`);
    }
    if (cortada) break;
  }

  // Control: ¿quedó alguna promo publicada fuera de todas las categorías?
  let completa = !cortada;
  if (completa) {
    const j = await get('/communications?pager=0');
    const total = Number(RE_TOTAL.exec(j?.message ?? '')?.[1]);
    for (const x of Array.isArray(j?.data) ? j.data : []) {
      if (!x.esCampaniaMadre && !porId.has(x.id)) porId.set(x.id, { x, cat: null });
    }
    if (Number.isFinite(total) && porId.size < total) {
      log(`  bbva: ${total - porId.size} promos no están en ninguna categoría; no borro las que faltan`);
      completa = false;
    }
  }

  const promos = [...porId.values()].map(({ x, cat }) => {
    if (cat) return convertir(x, cat);
    // Sin categoría: conservamos el rubro que ya tenía si lo había, si no lo adivinamos.
    const p = convertir(x);
    const vieja = anteriores.get(p.id);
    return vieja?.rubro && vieja.rubro !== 'otros' ? { ...p, rubro: vieja.rubro } : p;
  });
  log(`  bbva: ${promos.length} promos en ${pedidos} pedidos`);
  return { promos, completa };
}

/** Plan B (la API de categorías no respondió): el listado general, con rubro adivinado. */
async function leerSinCategorias({ maxPaginas, log, get }) {
  const promos = [];
  let paginas = 1;
  for (let p = 0; p < paginas && p < maxPaginas; p++) {
    const j = await get(`/communications?pager=${p}`);
    if (j.code !== 0 || !Array.isArray(j.data)) throw new Error(`BBVA respondió algo raro en la página ${p}`);
    const total = RE_PAGINAS.exec(j.message ?? '');
    if (total) paginas = Number(total[1]);
    for (const x of j.data) {
      if (x.esCampaniaMadre) continue;
      promos.push(convertir(x));
    }
    log(`  bbva: página ${p + 1}/${Math.min(paginas, maxPaginas)} (${promos.length} promos)`);
  }
  return { promos, completa: maxPaginas >= paginas };
}
