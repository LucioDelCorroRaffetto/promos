// Fuente: Banco Patagonia ("Club Patagonia", ahorrosybeneficios.bancopatagonia.com.ar, la tienda
// Magento a la que linkea bancopatagonia.com.ar). No hay API pública (GraphQL da 403): leemos el
// HTML público. robots.txt existe pero está vacío (no restringe nada).
// 1) Menú de la home -> categorías (~22). 2) Cada categoría, de a 36 por página (≈ 30 pedidos):
//    nombre, días, % o cuotas por segmento (Clásica / Plus / Singular), etiqueta ("Exclusivo NFC").
// 3) Página de cada beneficio (vigencia, tope, tarjetas, legales): solo para los nuevos o que
//    cambiaron, con máximo por corrida, y se vuelve a pedir cada 30 días (como galicia.js).
import { esperar } from './http.js';
import { inferirRubro } from '../modelo.js';
import { diasDesdeTexto, fechaDMY } from '../texto.js';

const WEB = 'https://ahorrosybeneficios.bancopatagonia.com.ar/ahorrosybeneficios/';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';
const TAM = 36; // máximo que acepta el listado

export const info = { id: 'patagonia', entidad: 'patagonia', nombre: 'Banco Patagonia', pausaMs: 1_500 };

/** Categorías del menú que no dicen nada del rubro. */
const NO_RUBRO = /rio negro|verano|ski|laderas|catedral|modo|fiestas|navidad|invierno|vacaciones|dia del|dia de la|mes de/;

export const DIAS_DETALLE = 30;
export function detalleReciente(fecha, hoy = new Date()) {
  return !!fecha && (hoy - new Date(`${fecha}T00:00:00Z`)) / 86_400_000 < DIAS_DETALLE;
}

async function getHTML(url, { reintentos = 2, timeoutMs = 30000 } = {}) {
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

export const texto = (s = '') =>
  String(s ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const normal = (s) => texto(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Menú de la home -> [{ url, nombre }] */
export function leerCategorias(html = '') {
  const out = [];
  const re = /<a href="([^"]+\.html)"\s+class="level-top"\s*><span>([^<]*)/g;
  for (let m; (m = re.exec(html));) out.push({ url: m[1], nombre: texto(m[2]) });
  // Primero las de rubro, así la categoría "principal" de cada beneficio es un rubro de verdad.
  return out.sort((a, b) => NO_RUBRO.test(normal(a.nombre)) - NO_RUBRO.test(normal(b.nombre)));
}

/** "CLASICA PLUS" + "15 %" -> [{ segmentos: ['Clásica','Plus'], pct: 15, cuotas: null }] */
function leerSegmentos(footer = '') {
  const out = [];
  const re = /class="list-promo-price-text">([\s\S]*?)<\/div>\s*<div class="list-promo-price-percentage">([\s\S]*?)<\/div>/g;
  for (let m; (m = re.exec(footer));) {
    const segmentos = [...m[1].matchAll(/misc-(clasica|plus|singular)/g)].map((s) => ({ clasica: 'Clásica', plus: 'Plus', singular: 'Singular' }[s[1]]));
    const val = texto(m[2]);
    const cuotas = /ncuotas">\s*(\d+)/.exec(m[2])?.[1];
    const pct = /(\d{1,3})\s*%/.exec(val)?.[1];
    out.push({ segmentos, pct: pct ? Number(pct) : null, cuotas: cuotas ? Number(cuotas) : null, texto: val });
  }
  return out;
}

/** Una página de categoría -> ítems crudos del listado. */
export function leerListado(html = '') {
  return html.split('<div class="product-item-info"').slice(1).map((b) => {
    const bloque = b.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
    const fin = bloque.indexOf('product-item-inner');
    const cab = fin > 0 ? bloque.slice(0, fin) : bloque;
    const link = /class="product-item-link"\s+href="([^"]+)"\s*>([\s\S]*?)<\/a>/.exec(cab);
    const footer = cab.slice(cab.indexOf('list-promo-footer'));
    return {
      id: Number(/product-item-info_(\d+)/.exec(cab)?.[1]),
      url: link?.[1] ?? '',
      nombre: texto(link?.[2]),
      dias: texto(/class="list-dias">([\s\S]*?)<\/div>/.exec(cab)?.[1]),
      tope: texto(/class="list-tope">([\s\S]*?)<\/div>/.exec(cab)?.[1]),
      etiqueta: texto(/class="list-promo6-price">[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/.exec(cab)?.[1]),
      modo: /class="img-logo-modo">\s*<img/.test(cab),
      niveles: leerSegmentos(footer),
    };
  }).filter((x) => x.id && x.url);
}

function armarTitulo(niveles) {
  const valor = (n) => (n.pct ? `${n.pct}%` : n.cuotas ? `${n.cuotas} cuotas sin interés` : n.texto);
  if (niveles.length === 1) return valor(niveles[0]) + (niveles[0].pct && niveles[0].cuotas ? ` + ${niveles[0].cuotas} cuotas` : '');
  return niveles.map((n) => `${valor(n)} ${n.segmentos.join('/')}`).join(' · ');
}

/**
 * Convierte un ítem del listado en Promo. El % es el más alto (segmento Singular); el detalle
 * por segmento queda en el título.
 * @param {ReturnType<typeof leerListado>[number]} x
 * @param {string[]} [categorias] nombres de las categorías del sitio donde aparece
 */
export function convertir(x, categorias = []) {
  const pcts = x.niveles.map((n) => n.pct).filter(Boolean);
  const cuotas = x.niveles.map((n) => n.cuotas).filter(Boolean);
  const rubroBanco = categorias.find((c) => !NO_RUBRO.test(normal(c))) ?? '';
  const titulo = armarTitulo(x.niveles) || x.nombre;
  const etiqueta = /^\s*$/.test(x.etiqueta) ? '' : x.etiqueta;
  const medios = [];
  if (x.modo || /modo/i.test(etiqueta) || categorias.some((c) => /^modo$/i.test(c))) medios.push('qr-modo');
  if (/nfc/i.test(etiqueta)) medios.push('nfc');
  return {
    id: `patagonia:${x.id}`,
    entidad: 'patagonia',
    comercio: x.nombre,
    rubro: inferirRubro(rubroBanco, x.nombre),
    titulo,
    descuentoPct: pcts.length ? Math.max(...pcts) : null,
    cuotas: cuotas.length ? Math.max(...cuotas) : null,
    tope: null,
    dias: diasDesdeTexto(x.dias),
    desde: null,
    hasta: null,
    medios,
    condiciones: [etiqueta ? `${etiqueta}.` : '', x.dias && !/todos los d/i.test(x.dias) ? `${x.dias}.` : '', /sin tope/i.test(x.tope) ? 'Sin tope.' : '']
      .filter(Boolean).join(' '),
    url: x.url,
    fuente: 'patagonia',
    meta: { listaHuella: [titulo, x.dias, x.tope, etiqueta, x.modo].join('|'), detalle: false },
  };
}

/** Página de un beneficio -> vigencia, tope, tarjetas y legales. */
export function leerDetalle(html = '') {
  const vig = /class="vigencia">\s*Del\s+(\d{1,2}\/\d{1,2}\/\d{2,4})\s+al\s+(\d{1,2}\/\d{1,2}\/\d{2,4})/i.exec(html);
  const topeTxt = texto(/data-th="Tope">([\s\S]*?)<\/div>/.exec(html)?.[1]);
  const montoTope = /\$\s*([\d.]+)/.exec(topeTxt)?.[1];
  const legales = texto(/<div id="popup-modal">([\s\S]*?)<\/div>/.exec(html)?.[1]).replace(/^Legales[^.]*?(?=[A-ZÁÉÍÓÚ]{4})/, '');
  const per = /POR MES|MENSUAL/i.test(legales) ? 'Mensual' : /POR SEMANA|SEMANAL/i.test(legales) ? 'Semanal' : /POR D[IÍ]A|DIARIO/i.test(legales) ? 'Diario' : null;
  const tarjetasHtml = [...html.matchAll(/class="add-att add-cards">([\s\S]*?)<\/div>/g)].map((m) => m[1]).join(' ');
  const tarjetas = [...tarjetasHtml.matchAll(/bp-marketplace\/beneficios\/[^"]*"\s+alt="([^"]+)"/g)].map((m) => m[1].toLowerCase());
  const medios = new Set();
  for (const t of tarjetas) {
    if (t.includes('visa')) medios.add('visa');
    if (t.includes('master')) medios.add('mastercard');
    if (t.includes('american') || t.includes('amex')) medios.add('amex');
    if (t.includes('contactless') || t.includes('nfc')) medios.add('nfc');
    if (t.includes('google pay')) medios.add('google-pay');
    if (t.includes('apple pay')) medios.add('apple-pay');
    if (t.includes('modo')) medios.add('qr-modo');
  }
  const l = legales.toLowerCase();
  if (/cr[eé]dito/.test(l)) medios.add('credito');
  if (/d[eé]bito/.test(l)) medios.add('debito');
  if (/\bmodo\b/.test(l) && !/excepci[oó]n de modo|excepto modo|excepci[oó]n de las billeteras/.test(l)) medios.add('qr-modo');
  let resumen = '';
  for (const o of legales.split(/(?<=\.)\s+/)) {
    if ((resumen + o).length > 450) break;
    resumen += `${resumen ? ' ' : ''}${o}`;
  }
  return {
    desde: vig ? fechaDMY(vig[1]) : null,
    hasta: vig ? fechaDMY(vig[2]) : null,
    tope: montoTope ? { monto: Number(montoTope.replace(/\./g, '')), frecuencia: per } : null,
    medios: [...medios],
    condiciones: resumen,
  };
}

export function aplicarDetalle(p, html) {
  const d = leerDetalle(html);
  return {
    ...p,
    desde: d.desde ?? p.desde,
    hasta: d.hasta ?? p.hasta,
    tope: d.tope ?? p.tope,
    medios: [...new Set([...p.medios, ...d.medios])],
    condiciones: [p.condiciones, d.condiciones].filter(Boolean).join(' '),
    meta: { ...p.meta, detalle: true, detalleEl: new Date().toISOString().slice(0, 10) },
  };
}

/**
 * @param {{anteriores?: Map<string, any>, maxDetalles?: number, maxPaginas?: number, log?: Function}} op
 * `maxPaginas` limita las páginas de listado POR CATEGORÍA.
 */
export async function leer({ anteriores = new Map(), maxDetalles = 250, maxPaginas = Infinity, log = () => {} } = {}) {
  const categorias = leerCategorias(await getHTML(WEB));
  if (!categorias.length) throw new Error('Patagonia: no encontré categorías en el menú (¿cambió la página?)');
  const vistos = new Map(); // id -> { x, cats: [] }
  let completa = true;
  for (const cat of categorias) {
    for (let p = 1; ; p++) {
      if (p > maxPaginas) { completa = false; break; }
      await esperar(info.pausaMs);
      let items;
      try {
        items = leerListado(await getHTML(`${cat.url}?product_list_limit=${TAM}&p=${p}`));
      } catch (e) {
        completa = false;
        log(`  patagonia: no pude leer ${cat.nombre} (página ${p}): ${e.message}`);
        break;
      }
      let nuevos = 0;
      for (const x of items) {
        const v = vistos.get(x.id);
        if (v) { if (!v.cats.includes(cat.nombre)) v.cats.push(cat.nombre); continue; }
        vistos.set(x.id, { x, cats: [cat.nombre] });
        nuevos++;
      }
      // Magento repite la última página si se pide una de más: cortamos al no haber nada nuevo.
      if (items.length < TAM || (nuevos === 0 && p > 1)) break;
    }
    log(`  patagonia: ${cat.nombre} -> ${vistos.size} beneficios distintos`);
  }

  const items = [...vistos.values()].map(({ x, cats }) => {
    const p = convertir(x, cats);
    const vieja = anteriores.get(p.id);
    const mismoListado = vieja?.meta?.detalle && vieja.meta.listaHuella === p.meta.listaHuella;
    const fechaDetalle = vieja?.meta?.detalleEl ?? vieja?.creadaEl?.slice(0, 10);
    const reusable = mismoListado ? (({ verificadaEl, creadaEl, huella, ...resto }) => resto)(vieja) : null;
    const pedir = !mismoListado || !detalleReciente(fechaDetalle);
    return { p, reusable, pedir, prioridad: mismoListado ? 1 : 0 };
  });

  const cola = items.filter((i) => i.pedir).sort((a, b) => a.prioridad - b.prioridad).slice(0, maxDetalles);
  let pedidos = 0;
  for (const item of cola) {
    try {
      await esperar(info.pausaMs);
      item.detallada = aplicarDetalle(item.p, await getHTML(item.p.url));
      pedidos++;
      if (pedidos % 50 === 0) log(`  patagonia: ${pedidos}/${cola.length} detalles pedidos`);
    } catch (e) {
      log(`  patagonia: no pude leer el detalle de ${item.p.url}: ${e.message}`);
    }
  }
  const promos = items.map((i) => i.detallada ?? i.reusable ?? i.p);
  const pendientes = items.filter((i) => i.pedir).length - pedidos;
  if (pendientes > 0) log(`  patagonia: quedan ${pendientes} detalles (vigencia/tope) por pedir; siguen en las próximas corridas`);
  return { promos, completa };
}
