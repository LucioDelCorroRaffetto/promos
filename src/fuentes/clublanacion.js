// Fuente: Club La Nación (club.lanacion.com.ar), páginas públicas, sin login. Su robots.txt solo prohíbe las
// búsquedas (?q=), que no se usan; el reglamento del club no habla de la lectura del catálogo y los términos
// que prohíben republicar son los de www.lanacion.com.ar.
// 1) El mapa del sitio da los ~570 comercios (1 pedido). 2) La página de cada uno trae sus beneficios en un
// JSON embebido: se piden los nuevos (hasta 300 por día) y se repasa el resto una vez por semana.
import { fechaDMY } from '../texto.js';
import { armarTitulo, conDetalle, jsonDespuesDe, leerTope, leerValor, limpio, pedirTexto, resumir, rubroDe } from './clubes.js';

const WEB = 'https://club.lanacion.com.ar';

export const info = { id: 'clublanacion', entidad: 'clublanacion', nombre: 'Club La Nación', pausaMs: 1_000 };

const DIA = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7 };

/** Mapa del sitio -> [{ clave: 'A10300', url }] */
export function leerMapa(xml = '') {
  const vistos = new Map();
  for (const m of xml.matchAll(/<loc>(https:\/\/club\.lanacion\.com\.ar\/beneficios\/[^<\s]+-(A\d+))<\/loc>/g)) if (!vistos.has(m[2])) vistos.set(m[2], m[1]);
  return [...vistos].map(([clave, url]) => ({ clave, url }));
}

/** "Black" / "Premium o Black"; null si también entra la Classic. */
function nivel(programas = []) {
  if (!programas.length || programas.includes('Classic')) return null;
  return ['Premium', 'Black'].filter((n) => programas.includes(n)).join(' o ') || programas.join(' o ');
}

/** Página de un comercio -> promos. Falla si no trae los datos, así no se confunde con "sin beneficios". */
export function leerComercio(html, url) {
  const c = jsonDespuesDe(html, '"accountReducer":');
  if (!c?.crmid || !Array.isArray(c.benefits?.list)) throw new Error('la página no trae los beneficios');
  const comercio = limpio(c.name);
  return c.benefits.list.filter((b) => b.id).map((b) => {
    const tipo = leerValor(b.type_benefit);
    const textoTitulo = limpio(b.title);
    const legal = limpio(b.legal);
    const cuerpo = [textoTitulo, limpio(b.description)].filter(Boolean).join('. ');
    // "20%" puede ser "20% en la segunda unidad": el texto manda si dice que no es directo.
    const { pct } = leerValor(`${b.type_benefit ?? ''} ${cuerpo}`);
    const dias = [...new Set((b.weekdays ?? []).map((d) => DIA[d]).filter(Boolean))].sort((x, y) => x - y);
    const n = nivel(b.program_name);
    return {
      id: `clublanacion:${c.crmid}-${b.id}`,
      entidad: 'clublanacion',
      comercio,
      rubro: rubroDe([c.subcategory?.name, c.category?.name].filter(Boolean), comercio),
      titulo: armarTitulo(tipo.valor, textoTitulo),
      descuentoPct: tipo.valor === leerValor(`${b.type_benefit ?? ''} ${cuerpo}`).valor ? pct : tipo.pct,
      cuotas: null,
      tope: leerTope(cuerpo) ?? leerTope(legal),
      dias: dias.length === 7 ? [] : dias,
      desde: fechaDMY(b.validity?.date_from),
      hasta: fechaDMY(b.validity?.date_to),
      medios: [],
      condiciones: [n ? `Solo con credencial ${n}.` : '', b.promocode ? 'Se usa con un código que da el club.' : '', b.transactionType === 'Online' ? 'Compra online.' : '',
        limpio(b.description), resumir(legal, 500)].filter(Boolean).join(' '),
      url,
      fuente: 'clublanacion',
    };
  });
}

export async function leer({ anteriores = new Map(), maxDetalles = 300, log = () => {} } = {}) {
  const comercios = leerMapa(await pedirTexto(`${WEB}/sitemap-cuentas.xml`, { accept: 'application/xml' }));
  if (!comercios.length) throw new Error('Club La Nación: el mapa del sitio no trae comercios (¿cambió?)');
  log(`  clublanacion: ${comercios.length} comercios en el mapa del sitio`);
  const items = comercios.map(({ clave, url }) => ({ clave, pedir: async () => leerComercio(await pedirTexto(url), url) }));
  const { promos } = await conDetalle(items, { anteriores, nombre: 'clublanacion', pausaMs: info.pausaMs, maxDetalles, diasRepaso: 7, log });
  return { promos, completa: true };
}
