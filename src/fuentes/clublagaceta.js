// Fuente: Club La Gaceta, de Tucumán (club.lagaceta.com.ar), páginas públicas, sin login. Su robots.txt permite todo
// ("Allow: /") y los términos que prohíben republicar nombran uno por uno los sitios del diario, sin el del club.
// 1) Cada rubro del menú: la primera tanda viene en la página y las otras con el mismo POST que usa "ver más".
// 2) Página de cada beneficio (vigencia, condiciones, dirección): nuevos o cambiados, y repaso cada 15 días.
import { esperar } from './http.js';
import { fechaDMY } from '../texto.js';
import { armarTitulo, conDetalle, diasEnTexto, leerTope, leerValor, limpio, pedirTexto, resumir, rubroDe } from './clubes.js';

const WEB = 'https://club.lagaceta.com.ar';

export const info = { id: 'clublagaceta', entidad: 'clublagaceta', nombre: 'Club La Gaceta', pausaMs: 1_000 };

export function leerRubros(xml = '') {
  return [...new Map([...xml.matchAll(/https:\/\/club\.lagaceta\.com\.ar\/beneficios\/(\d+)\/([a-z0-9-]+)/g)].map((m) => [m[1], { id: m[1], nombre: m[2].replace(/-/g, ' '), url: m[0] }])).values()];
}

/** Tarjetas de un listado (página o tanda del "ver más"). */
export function leerTarjetas(html = '') {
  const i = html.indexOf('id="listCont"');
  return (i >= 0 ? html.slice(i) : html).split(/<a href="(?=https:\/\/club\.lagaceta\.com\.ar\/beneficio\/)/).slice(1).map((b) => {
    const [, url, id] = /^((?:https:\/\/club\.lagaceta\.com\.ar)\/beneficio\/(\d+)\/[^"]*)"/.exec(b) ?? [];
    return { id, url, nombre: limpio(/<h3>([\s\S]*?)<\/h3>/.exec(b)?.[1]).replace(/\.$/, ''), valor: limpio(/class="discount">([\s\S]*?)<\/div>/.exec(b)?.[1]), dias: limpio(/<p>([\s\S]*?)<\/p>/.exec(b)?.[1]) };
  }).filter((x) => x.id && x.nombre);
}

export function leerBeneficio(html, x) {
  const promo = /class="promo">([\s\S]*?)class="info">/.exec(html)?.[1];
  if (!promo) throw new Error('la página no trae el beneficio');
  const valorTexto = limpio(/class="percent">([\s\S]*?)<\/div>/.exec(promo)?.[1]) || x.valor;
  const dias = limpio(/<h3>[\s\S]*?<b>([\s\S]*?)<\/b>/.exec(promo)?.[1]) || x.dias;
  const vence = /V[aá]lido hasta (?:el )?(\d{1,2}\/\d{1,2}\/\d{2,4})/i.exec(limpio(promo))?.[1];
  const texto = limpio(/<p>([\s\S]*?)<\/p>/.exec(promo)?.[1]);
  const visible = limpio(/class="terms visible">([\s\S]*?)<\/div>/.exec(html)?.[1]);
  const legal = limpio(/class="terms js-terms">([\s\S]*?)<\/div>/.exec(html)?.[1]);
  const desde = /desde el (\d{1,2}\/\d{1,2}\/\d{2,4})/i.exec(legal)?.[1];
  const lugares = [...new Set([...html.matchAll(/class="txt">\s*<p>([\s\S]*?)<\/p>/g)].map((m) => limpio(m[1])).filter(Boolean))].slice(0, 5);
  const { valor } = leerValor(valorTexto);
  const todo = leerValor(`${valorTexto} ${texto}`);
  return [{
    id: `clublagaceta:${x.id}`,
    entidad: 'clublagaceta',
    comercio: x.nombre,
    rubro: rubroDe([x.rubro].filter(Boolean), x.nombre),
    titulo: armarTitulo(valor, texto || valorTexto),
    descuentoPct: valor ? todo.pct : null,
    cuotas: null,
    tope: leerTope(texto) ?? leerTope(legal),
    dias: diasEnTexto(`los ${dias}`) ?? [],
    desde: fechaDMY(desde),
    hasta: fechaDMY(vence),
    medios: [],
    condiciones: [visible && visible !== texto ? resumir(visible, 300) : '', resumir(legal.replace(/^PARA M[AÁ]S INFORMACI[OÓ]N CONSULTE EN \S+\s*/i, ''), 450), lugares.length ? `Locales: ${lugares.join(' · ')}.` : ''].filter(Boolean).join(' '),
    url: x.url,
    fuente: 'clublagaceta',
  }];
}

export async function leer({ anteriores = new Map(), maxPaginas = Infinity, maxDetalles = 300, log = () => {}, pausaMs = info.pausaMs } = {}) {
  const rubros = leerRubros(await pedirTexto(`${WEB}/sitemap-categories.xml`, { accept: 'application/xml' }));
  if (!rubros.length) throw new Error('Club La Gaceta: no encontré los rubros (¿cambió el sitio?)');
  const vistos = new Map();
  let completa = true;
  const sumar = (l, rubro) => { for (const x of l) if (!vistos.has(x.id)) vistos.set(x.id, { ...x, rubro }); };
  for (const r of rubros) {
    try {
      await esperar(pausaMs);
      const html = await pedirTexto(r.url);
      if (!html.includes('id="listCont"')) throw new Error('la página no trae el listado');
      sumar(leerTarjetas(html), r.nombre);
      const paginas = Math.min(Number(/id="pagination" value="(\d+)"/.exec(html)?.[1] ?? 1), 50);
      for (let p = 2; p <= paginas; p++) {
        if (p > maxPaginas) { completa = false; break; }
        await esperar(pausaMs);
        const j = JSON.parse(await pedirTexto(`${WEB}/beneficio/ver_mas`, { accept: 'application/json', form: { pagination: String(paginas), rubro_id: r.id, dias_f: '', descuentos_f: '', coordenadas: '1', pagina: String(p) } }));
        if (!j.status) break; // el sitio avisa así que no hay más
        sumar(leerTarjetas(j.html), r.nombre);
      }
    } catch (e) {
      completa = false;
      log(`  clublagaceta: no pude leer ${r.nombre}: ${e.message}`);
    }
  }
  if (!vistos.size) throw new Error('Club La Gaceta: no encontré beneficios (¿cambió la página?)');
  log(`  clublagaceta: ${vistos.size} beneficios en ${rubros.length} rubros`);
  const items = [...vistos.values()].map((x) => ({ clave: x.id, huella: [x.nombre, x.valor, x.dias].join('|'), pedir: async () => leerBeneficio(await pedirTexto(x.url), x) }));
  const { promos } = await conDetalle(items, { anteriores, nombre: 'clublagaceta', pausaMs, maxDetalles, diasRepaso: 15, log });
  return { promos, completa };
}
