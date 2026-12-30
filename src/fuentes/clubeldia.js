// Fuente: Club El Día, de La Plata (club.eldia.com), páginas públicas, sin login. No publica robots.txt (404) y su
// reglamento no prohíbe leer el catálogo. No informa vigencia: las promos quedan sin fecha.
// 1) Buscador sin filtros, paginado (/Home/Buscar?page=N). 2) Ficha de cada beneficio: nuevos o cambiados, y repaso
// cada 15 días.
import { esperar } from './http.js';
import { armarTitulo, conDetalle, diasEnTexto, leerTope, leerValor, limpio, pedirTexto, rubroDe } from './clubes.js';

const WEB = 'https://club.eldia.com';

export const info = { id: 'clubeldia', entidad: 'clubeldia', nombre: 'Club El Día', pausaMs: 1_000 };

export function leerListado(html = '') {
  const comercios = html.split(/<a href="(?=\/beneficios\/ficha\?id=\d)/).slice(1).map((b) => ({
    id: /ficha\?id=(\d+)/.exec(b)[1],
    nombre: limpio(/<h4>([\s\S]*?)<\/h4>/.exec(b)?.[1]),
    rubro: limpio(/class="rubro">([\s\S]*?)<\/p>/.exec(b)?.[1]),
    valor: limpio(/class="sticker">([\s\S]*?)<\/(?:p|div)>/.exec(b)?.[1]),
  })).filter((x) => x.nombre);
  const ultima = Math.max(1, ...[...html.matchAll(/\/Home\/Buscar\?page=(\d+)/g)].map((m) => Number(m[1])));
  return { comercios, ultima };
}

const etiqueta = (html, id, n = 0) => limpio([...html.matchAll(new RegExp(`id="${id}"[^>]*>([\\s\\S]*?)<\\/(?:label|h1|h4)>`, 'g'))][n]?.[1]);

export function leerFicha(html, x) {
  const comercio = etiqueta(html, 'lbComercio') || x.nombre;
  const beneficio = etiqueta(html, 'lbBeneficio');
  if (!beneficio) throw new Error('la ficha no trae el beneficio');
  const { valor, pct } = leerValor(beneficio);
  const detalle = etiqueta(html, 'lbdetalle', 1).toLowerCase().replace(/^\p{L}/u, (l) => l.toUpperCase()).replace(/[.\s]+$/, '');
  const bases = limpio(/Bases y Condiciones<\/small>([\s\S]*?)<\/address>/.exec(html)?.[1]);
  const dias = etiqueta(html, 'lbDias');
  const lugar = [etiqueta(html, 'lbDireccion'), etiqueta(html, 'lbLocalidadPcia')].filter(Boolean).join(', ');
  return [{
    id: `clubeldia:${x.id}`,
    entidad: 'clubeldia',
    comercio,
    rubro: rubroDe([x.rubro].filter(Boolean), comercio),
    titulo: valor ? armarTitulo(valor, beneficio.replace(/^descuento\s+(\d+)\s*%$/i, '$1% de descuento')) : armarTitulo(null, beneficio),
    descuentoPct: pct,
    cuotas: null,
    tope: leerTope(bases),
    dias: diasEnTexto(`los ${dias}`) ?? [],
    desde: null,
    hasta: null,
    medios: [],
    condiciones: [detalle ? `${detalle}.` : '', bases && !/[.!]$/.test(bases) ? `${bases}.` : bases, lugar ? `Local: ${lugar}.` : ''].filter(Boolean).join(' '),
    url: `${WEB}/beneficios/ficha?id=${x.id}`,
    fuente: 'clubeldia',
  }];
}

export async function leer({ anteriores = new Map(), maxPaginas = Infinity, maxDetalles = 200, log = () => {}, pausaMs = info.pausaMs } = {}) {
  const vistos = new Map();
  let completa = true;
  for (let p = 1, ultima = 1; p <= ultima; p++) {
    if (p > maxPaginas) { completa = false; break; }
    if (p > 1) await esperar(pausaMs);
    try {
      const r = leerListado(await pedirTexto(`${WEB}/Home/Buscar?page=${p}`));
      if (!r.comercios.length) throw new Error('vino sin beneficios');
      ultima = Math.min(Math.max(ultima, r.ultima), 100);
      for (const x of r.comercios) vistos.set(x.id, x);
    } catch (e) {
      if (p === 1) throw new Error(`Club El Día: no pude leer el listado: ${e.message}`);
      completa = false;
      log(`  clubeldia: no pude leer la página ${p}: ${e.message}`);
      break;
    }
  }
  log(`  clubeldia: ${vistos.size} beneficios en el listado`);
  const items = [...vistos.values()].map((x) => ({ clave: x.id, huella: [x.nombre, x.rubro, x.valor].join('|'), pedir: async () => leerFicha(await pedirTexto(`${WEB}/beneficios/ficha?id=${x.id}`), x) }));
  const { promos } = await conDetalle(items, { anteriores, nombre: 'clubeldia', pausaMs, maxDetalles, diasRepaso: 15, log });
  return { promos, completa };
}
