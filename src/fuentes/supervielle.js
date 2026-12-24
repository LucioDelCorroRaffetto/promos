// Fuente: Banco Supervielle (supervielle.com.ar/personas/beneficios). No hay API: la página es
// Next.js y trae el catálogo completo (~300 beneficios) embebido en el payload RSC
// (self.__next_f.push). El buscador filtra y pagina del lado del navegador, así que con UN solo
// pedido HTML (≈ 1,6 MB) tenemos todo. robots.txt: "Allow: /".
// Los legales largos vienen como referencias "$cf" a bloques de texto ("cf:T548,<texto>") que
// resolvemos acá mismo.
import { leerPorcentaje, leerCuotas } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { fechaDMY } from '../texto.js';

const WEB = 'https://www.supervielle.com.ar/personas/beneficios';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'supervielle', entidad: 'supervielle', nombre: 'Supervielle', pausaMs: 1_000 };

/** Rubros del banco (rubro.value) -> texto que entiende inferirRubro. Los que no están se usan tal cual. */
const RUBRO = {
  automotor: 'vehiculo', bodegas: 'bodega', carnicerias: 'supermercado', 'gastronomia-general': 'gastronomia',
  restaurantes: 'restaurant', tecnologia: 'electro', 'mercado-libre': '', 'promos-mastercard': '', 'promos-visa': '',
};
const DIAS = { lun: 1, mar: 2, mie: 3, jue: 4, vie: 5, sab: 6, dom: 7 };

/** Junta los pedazos del payload RSC (self.__next_f.push([1,"..."])) en un solo texto. */
export function payloadRSC(html) {
  return [...html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)]
    .map((m) => JSON.parse(`"${m[1]}"`))
    .join('');
}

/** Lee el array JSON que empieza en rsc[inicio] === '['. */
function arrayEn(rsc, inicio) {
  let prof = 0;
  let enTexto = false;
  for (let i = inicio; i < rsc.length; i++) {
    const c = rsc[i];
    if (enTexto) {
      if (c === '\\') i++;
      else if (c === '"') enTexto = false;
    } else if (c === '"') enTexto = true;
    else if (c === '[' || c === '{') prof++;
    else if (c === ']' || c === '}') {
      prof--;
      if (prof === 0) return JSON.parse(rsc.slice(inicio, i + 1));
    }
  }
  throw new Error('array sin cerrar');
}

/** Resuelve valores RSC: "$$15.000" -> "$15.000", "$undefined" -> null, "$cf" -> bloque de texto cf:T<len>,... */
export function resolverRSC(v, rsc, buf = Buffer.from(rsc)) {
  if (typeof v !== 'string' || !v.startsWith('$')) return v;
  if (v.startsWith('$$')) return v.slice(1);
  if (v === '$undefined') return null;
  const ref = /^\$([0-9a-f]+)$/.exec(v)?.[1];
  if (!ref) return v;
  const marca = Buffer.from(`\n${ref}:T`);
  const i = buf.indexOf(marca);
  if (i < 0) return '';
  const coma = buf.indexOf(0x2c, i + marca.length); // ','
  const largo = parseInt(buf.subarray(i + marca.length, coma).toString(), 16);
  return buf.subarray(coma + 1, coma + 1 + largo).toString('utf8'); // el largo está en bytes
}

/** Saca del HTML de la página las tarjetas de beneficios, con los legales ya resueltos. */
export function extraerTarjetas(html) {
  const rsc = payloadRSC(html);
  const buf = Buffer.from(rsc);
  for (let k = rsc.indexOf('"cards":['); k >= 0; k = rsc.indexOf('"cards":[', k + 1)) {
    const cards = arrayEn(rsc, k + '"cards":'.length);
    if (!cards.length || !('oferta' in cards[0])) continue;
    return cards.map((c) => ({
      ...c,
      tope: resolverRSC(c.tope, rsc, buf),
      legales: (c.legales ?? []).map((l) => resolverRSC(l, rsc, buf)).filter(Boolean),
    }));
  }
  return null;
}

/** ["lun","mar",...] -> [1,2,...]; los 7 -> [] */
export function leerDias(dias = []) {
  const d = [...new Set(dias.map((x) => DIAS[x]).filter(Boolean))].sort((a, b) => a - b);
  return d.length === 7 ? [] : d;
}

/** "01/08/26 al 31/03/27" -> { desde: '2026-08-01', hasta: '2027-03-31' } */
export function leerVigencia(s = '') {
  const [a, b] = String(s ?? '').split(/\s+al\s+/i);
  return { desde: fechaDMY(a), hasta: fechaDMY(b ?? '') };
}

function frecuenciaTope(legal) {
  const t = legal.toLowerCase();
  if (/tope[^.]{0,30}mensual|por mes\b|mensual(es)?\s+de\s+\$/.test(t)) return 'Mensual';
  if (/tope[^.]{0,30}semanal|por semana/.test(t)) return 'Semanal';
  if (/tope[^.]{0,30}diario|por d[ií]a\b/.test(t)) return 'Diario';
  if (/por (transacci[oó]n|compra|operaci[oó]n)/.test(t)) return 'Por transacción';
  return null;
}

function medios(c, legal) {
  const m = new Set();
  const t = `${c.name ?? ''} ${c.medioTexto ?? ''} ${legal}`.toLowerCase();
  // MODO: por el nombre ('Coto con MODO') o porque el legal dice que se paga con MODO. Los legales
  // largos de cuotas nombran MODO solo para aclarar la marca, así que no alcanza con que aparezca.
  if (/\bcon modo\b/.test(String(c.name ?? '').toLowerCase()) || /pagando con (modo|qr)|(app|desde|trav[eé]s de) modo\b|\bqr\b/.test(legal.toLowerCase())) m.add('qr-modo');
  if (/\bnfc\b|contactless/.test(t)) m.add('nfc');
  if ((c.medios ?? []).includes('credito')) m.add('credito');
  if ((c.medios ?? []).includes('debito')) m.add('debito');
  if (/\bvisa\b/.test(t) || c.rubro?.value === 'promos-visa') m.add('visa');
  if (/master\s*card/.test(t) || c.rubro?.value === 'promos-mastercard') m.add('mastercard');
  return [...m];
}

/** '$15.000' / '$2.500,50' -> 15000 / 2500.5 (formato argentino; montoONull de comun.js lee '15.000' como 15). */
export function montoAR(s) {
  const n = Number(String(s ?? '').replace(/[^\d,]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

const corto = (s, max = 300) => (s.length > max ? `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : s);

export function convertir(c) {
  const legal = (c.legales ?? []).join(' ').replace(/\s+/g, ' ').trim();
  const oferta = String(c.oferta ?? '').trim();
  const comercio = String(c.name ?? '').replace(/\s+con\s+(modo|visa|master\s*card)\s*$/i, '').trim();
  const valor = String(c.rubro?.value ?? '').replace(/^carnicerias-.*/, 'carnicerias');
  const rubroBanco = valor in RUBRO ? RUBRO[valor] : c.rubro?.label ?? '';
  const monto = montoAR(c.tope);
  const { desde, hasta } = leerVigencia(c.vigencia);
  const segs = c.segmentos ?? [];
  const soloIdentite = segs.length > 0 && segs.every((s) => s === 'identite');
  // Los legales cortos (los de MODO) son un resumen útil; los largos (CFTEA, CUIT...) no.
  const legalCorto = legal && !/^CFTEA/i.test(legal) ? corto(legal) : '';
  return {
    id: `supervielle:${c.id}`,
    entidad: 'supervielle',
    comercio,
    rubro: inferirRubro(rubroBanco, comercio),
    titulo: oferta,
    descuentoPct: leerPorcentaje(oferta),
    cuotas: leerCuotas(oferta),
    tope: monto ? { monto, frecuencia: frecuenciaTope(legal) } : null,
    dias: leerDias(c.dias),
    desde,
    hasta,
    medios: medios(c, legal),
    condiciones: [
      soloIdentite ? 'Exclusivo clientes Identité.' : '',
      c.medioTexto ? `${c.medioTexto}.` : '',
      legalCorto,
    ].filter(Boolean).join(' '),
    url: WEB,
    fuente: 'supervielle',
  };
}

/**
 * @param {{maxPaginas?: number, anteriores?: Map<string, any>, log?: Function}} op
 * Es un solo pedido: `maxPaginas` y `anteriores` no cambian nada.
 */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {} } = {}) {
  void maxPaginas;
  void anteriores;
  const res = await fetch(WEB, {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${WEB}`);
  const cards = extraerTarjetas(await res.text());
  if (!cards) throw new Error('Supervielle: no encontré el listado de beneficios en la página (¿cambió el sitio?)');
  const promos = new Map();
  for (const c of cards) {
    if (!c?.id) continue;
    const p = convertir(c);
    promos.set(p.id, p);
  }
  log(`  supervielle: ${promos.size} promos`);
  return { promos: [...promos.values()], completa: true };
}
