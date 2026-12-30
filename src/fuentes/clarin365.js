// Fuente: Clarín 365 (365.clarin.com), con la misma API pública que usa su buscador, sin login.
// El sitio no publica robots.txt (da 404) y su reglamento no habla de la lectura del catálogo; los términos
// que prohíben republicar son los de www.clarin.com. Un solo pedido trae los ~900 comercios.
// La API no informa vigencia: las promos quedan sin fecha y se borran cuando dejan de estar publicadas.
import { getJSON } from './http.js';
import { diasDesdeTexto } from '../texto.js';
import { armarTitulo, diasEnTexto, leerTope, leerValor, limpio, resumir, rubroDe } from './clubes.js';

const WEB = 'https://365.clarin.com';
const API = `${WEB}/api/v1/search/companies`;

export const info = { id: 'clarin365', entidad: 'clarin365', nombre: 'Clarín 365', pausaMs: 1_000 };

/** Los beneficios vienen pegados con una coma sin espacio: "20% en café.,10% en tortas." */
export const separar = (s = '') => String(s ?? '').split(/(?<!\d),(?=\d{1,3} ?%|\d ?[xX] ?\d|\$|[A-ZÁÉÍÓÚ¡])/).map(limpio).filter(Boolean);

const valores = (lista) => new Set((lista ?? []).map((v) => leerValor(v).valor ?? limpio(v).toLowerCase()));

/** Para qué credencial es: 'plus', 'clasica' o null (las dos). */
function nivelDe(x, texto, valor) {
  if (x.cardApply?.length && !x.cardApply.includes('365')) return 'plus';
  if (/365 plus (?:unicamente|exclusiv)|(?:exclusiv|solo|únicamente|unicamente)[^.]{0,45}365 plus/i.test(texto) && !/365 y 365 plus/i.test(texto)) return 'plus';
  const clasica = valores(x.benefitClassic);
  const plus = valores(x.benefitPlus);
  const v = valor ?? 'especial';
  if (plus.has(v) && !clasica.has(v)) return 'plus';
  if (clasica.has(v) && !plus.has(v)) return 'clasica';
  return null;
}
const TEXTO_NIVEL = { plus: 'Solo con credencial 365 Plus.', clasica: 'Con credencial 365 Clásica; con 365 Plus hay otro descuento.' };

const lindo = (s) => limpio(s).toLowerCase().replace(/(^|\s)\p{L}/gu, (l) => l.toUpperCase());

/** Un comercio -> una promo por cada descuento distinto (mismo valor, credencial y días van juntos). */
export function convertir(x) {
  const textos = separar(x.benefitDescriptions);
  const titulos = separar(x.benefitTitles);
  const unico = titulos.length === 1 ? leerValor(titulos[0]).valor : null;
  const delComercio = diasDesdeTexto((x.applyDays ?? []).join(', '));
  const grupos = new Map();
  for (const texto of textos.length ? textos : titulos) {
    const propio = leerValor(texto);
    const { valor, pct } = propio.valor ? propio : leerValor(unico ?? '');
    const nivel = nivelDe(x, texto, valor);
    const dias = diasEnTexto(texto) ?? (delComercio.length === 7 ? [] : delComercio);
    const id = [`clarin365:${x.id}`, valor?.replace('%', '') ?? 'especial', nivel, dias.length ? `d${dias.join('')}` : ''].filter(Boolean).join('-');
    if (!grupos.has(id)) grupos.set(id, { valor, pct, nivel, dias, textos: [] });
    const g = grupos.get(id);
    if (g.pct == null || pct == null) g.pct = null;
    if (!g.textos.includes(texto)) g.textos.push(texto);
  }
  const lugares = (x.provinces ?? []).map(lindo);
  const comercio = limpio(x.companyName);
  return [...grupos].map(([id, g]) => ({
    id,
    entidad: 'clarin365',
    comercio,
    rubro: rubroDe([x.subcategory, x.category].filter(Boolean), comercio),
    titulo: g.textos.length > 1 ? `${armarTitulo(g.valor, '')} en ${g.textos.length} opciones` : armarTitulo(g.valor, g.textos[0]),
    descuentoPct: g.pct,
    cuotas: null,
    tope: g.textos.map(leerTope).find(Boolean) ?? null,
    dias: g.dias,
    desde: null,
    hasta: null,
    medios: [],
    condiciones: [TEXTO_NIVEL[g.nivel], resumir(g.textos.map((t) => (/[.!?]$/.test(t) ? t : `${t}.`)).join(' '), 600),
      lugares.length && lugares.length < 12 ? `Locales en: ${lugares.join(', ')}.` : '', x.companyType === 'Tienda Online' ? 'También en su tienda online.' : ''].filter(Boolean).join(' '),
    url: `${WEB}/${x.categorySlug}/${x.subcategorySlug}/${x.companySlug}`,
    fuente: 'clarin365',
  }));
}

export async function leer({ log = () => {} } = {}) {
  const j = await getJSON(`${API}?limit=2000`, { timeoutMs: 60_000 });
  if (!Array.isArray(j?.items) || !j.items.length) throw new Error('Clarín 365 no devolvió comercios (¿cambió su buscador?)');
  const promos = j.items.filter((x) => x.published !== false && x.id && x.companyName).flatMap(convertir);
  const completa = j.items.length >= (j.total ?? Infinity);
  log(`  clarin365: ${j.items.length}/${j.total} comercios (${promos.length} promos)`);
  return { promos, completa };
}
