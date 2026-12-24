// Fuente: Brubank (brubank.com/beneficios). Brubank no está en MODO: publica sus promos en una
// página Webflow estática, sin API. Cada promo es una tarjeta:
//   <h4 class="... titulo-promo-(dark|purple|light)"><strong>30% de reintegro</strong><br/>Burger King</h4>
//   <p class="... parrafo-promo-..."><span class="span-tope">Tope de reintegro: $6.000</span>Todos los días<br/>
//      <a href="https://help.brubank.com/...">Ir a promo ›</a></p>
// La página está dividida por plan: cada bloque termina con "¿Qué estás esperando para tener
// Plan Ultra/Plus?"; el último bloque (sin ese cierre) es para todos los clientes (Plan One).
// robots.txt permite /beneficios. Un solo pedido. No trae fechas de vigencia.
import { esperar } from './http.js';
import { leerPorcentaje, montoONull } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { compacto, diasDesdeTexto } from '../texto.js';

const WEB = 'https://www.brubank.com/beneficios';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'brubank', entidad: 'brubank', nombre: 'Brubank', pausaMs: 1_000 };

const texto = (s = '') => s
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
  .replace(/[\u200b-\u200d]/g, '')
  .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);

/** "3 a 12 cuotas", "3, 6 y 12 cuotas", "Hasta 6 cuotas" -> máximo de cuotas. */
export function cuotasMax(s = '') {
  if (!/cuotas/i.test(s)) return null;
  const n = [...s.replace(/\d{1,3}\s*%/g, '').matchAll(/\d{1,2}/g)].map((m) => Number(m[0]));
  return n.length ? Math.max(...n) : null;
}

/** Extrae las tarjetas crudas del HTML: [{ oferta, comercio, tope, dias, url, plan }]. */
export function extraer(html = '') {
  // Bloques por plan: lo que hay antes de cada "para tener Plan X" es de ese plan.
  const cortes = [...html.matchAll(/para tener Plan (\w+)/gi)].map((m) => ({ i: m.index, plan: m[1] }));
  const planDe = (i) => cortes.find((c) => c.i > i)?.plan ?? null;
  const re = /<h4 class="[^"]*titulo-promo-[^"]*">([\s\S]*?)<\/h4>\s*(?:<\/div>\s*)?<p class="[^"]*parrafo-promo[^"]*">([\s\S]*?)<\/p>/g;
  const out = [];
  for (const m of html.matchAll(re)) {
    const cab = texto(m[1]);
    if (cab.length < 2) continue;
    const comercio = cab.at(-1);
    const oferta = cab.slice(0, -1).join(' ');
    const lineas = texto(m[2]).filter((l) => !/ir a promo/i.test(l));
    const tope = lineas.find((l) => /tope/i.test(l)) ?? '';
    const dias = lineas.find((l) => !/tope/i.test(l)) ?? '';
    const url = /href="([^"]+)"/.exec(m[2])?.[1]?.replace(/\?.*$/, '').replace(/^http:/, 'https:') ?? WEB;
    out.push({ oferta, comercio, tope, dias, url, plan: planDe(m.index) });
  }
  return out;
}

/** Medios según el título del artículo de ayuda ("...tarjeta-de-debito-y-credito-visa-brubank"). */
function medios(url, oferta) {
  const s = url.toLowerCase();
  const m = [];
  if (s.includes('credito') || /cuotas/i.test(oferta)) m.push('credito');
  if (s.includes('debito')) m.push('debito');
  if (s.includes('visa')) m.push('visa');
  return m;
}

export function convertir(x) {
  const cuotas = cuotasMax(x.oferta);
  const pct = leerPorcentaje(x.oferta);
  const tope = /sin tope/i.test(x.tope) ? null : montoONull(x.tope.replace(/\./g, ''));
  const plan = x.plan && !/^one$/i.test(x.plan) ? `Plan ${x.plan}` : '';
  return {
    id: `brubank:${compacto(plan || 'todos')}-${compacto(x.comercio)}-${cuotas && !pct ? 'cuotas' : 'pct'}`,
    entidad: 'brubank',
    comercio: x.comercio,
    rubro: inferirRubro(x.comercio, x.url.replace(/[-/]/g, ' ')),
    titulo: x.oferta.replace(/\s+/g, ' '),
    descuentoPct: pct,
    cuotas,
    tope: tope ? { monto: tope, frecuencia: null } : null,
    dias: diasDesdeTexto(x.dias),
    desde: null,
    hasta: null,
    medios: medios(x.url, x.oferta),
    condiciones: [
      plan ? `Exclusivo ${plan}.` : '',
      x.dias ? `${x.dias.replace(/\.$/, '')}.` : '',
      'Con tarjeta Brubank; ver condiciones en el link.',
    ].filter(Boolean).join(' '),
    url: x.url,
    fuente: 'brubank',
    meta: { plan: x.plan },
  };
}

export async function leer({ log = () => {} } = {}) {
  let html = '';
  for (let intento = 0; intento < 3 && !html; intento++) {
    if (intento) await esperar(2000 * intento);
    try {
      const res = await fetch(WEB, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${WEB}`);
      html = await res.text();
    } catch (e) {
      if (intento === 2) throw e;
    }
  }
  const promos = new Map();
  for (const x of extraer(html)) {
    const p = convertir(x);
    if (!promos.has(p.id)) promos.set(p.id, p);
  }
  if (!promos.size) throw new Error('Brubank: no encontré promos en la página (¿cambió el diseño?)');
  log(`  brubank: ${promos.size} promos`);
  return { promos: [...promos.values()], completa: true };
}
