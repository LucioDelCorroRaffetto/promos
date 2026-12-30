// Lo que comparten los lectores de clubes de beneficios (Clarín 365, La Nación, La Voz, La Gaceta, El Día).
// Los datos salen de JSON o del HTML: nunca se ejecuta el código de las páginas.
import { esperar } from './http.js';
import { inferirRubro } from '../modelo.js';
import { diasDesdeTexto, normalizar } from '../texto.js';

export const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

/** GET (o POST de formulario, si viene `form`) con el User-Agent del proyecto y pocos reintentos. */
export async function pedirTexto(url, { form, accept = 'text/html', reintentos = 2, timeoutMs = 30000 } = {}) {
  let ultimoError;
  for (let intento = 0; intento <= reintentos; intento++) {
    try {
      const res = await fetch(url, {
        ...(form ? { method: 'POST', body: new URLSearchParams(form) } : {}),
        headers: { 'User-Agent': UA, Accept: accept },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
      return await res.text();
    } catch (e) {
      ultimoError = e;
      if (intento < reintentos) await esperar(2000 * (intento + 1));
    }
  }
  throw ultimoError;
}

const ENTIDADES_HTML = { nbsp: ' ', amp: '&', quot: '"', apos: "'", aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', uuml: 'ü', iexcl: '¡', iquest: '¿', ordm: 'º', deg: '°', ndash: '–', mdash: '—', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…' };

/** HTML -> texto en una línea. */
export const limpio = (s) => String(s ?? '')
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&#(x?)([0-9a-f]+);/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : m; })
  .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES_HTML[n] ?? m)
  .replace(/\s+/g, ' ').trim();

/** Primeras oraciones hasta `max` letras, sin cortar por la mitad. */
export function resumir(texto, max = 450) {
  if (texto.length <= max) return texto;
  let r = '';
  for (const o of texto.split(/(?<=\.)\s+/)) {
    if ((r + o).length > max) break;
    r += `${r ? ' ' : ''}${o}`;
  }
  return r || `${texto.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

/**
 * Qué descuento dice un texto. "2x1" no es "50%": hay que llevar dos, así que va sin porcentaje.
 * Tampoco es un descuento directo el "50% en la segunda unidad" ni el "100%" de un regalo.
 * @returns {{ valor: string|null, pct: number|null }}
 */
export function leerValor(texto = '') {
  const t = normalizar(String(texto).replace(/%/g, ' porciento ')); // normalizar() saca el signo
  const nxm = /(?<![\da-z])([2-9]) ?x ?([1-8])(?![\da-z])/.exec(t);
  const m = /(?<!\d )(?<!\d)(\d{1,3}) porciento/.exec(t);
  if (nxm && Number(nxm[1]) > Number(nxm[2]) && !(m && m.index < nxm.index)) return { valor: `${nxm[1]}x${nxm[2]}`, pct: null };
  if (!m) return { valor: null, pct: null };
  const n = Number(m[1]);
  const segunda = /\b(?:segund[ao]|2d[ao]|2 ?[ao]) (?:unidad|producto|prenda|entrada|menu|plato|par|persona|pizza|cerveza|trago|articulo)/.test(t);
  return { valor: `${n}%`, pct: n > 0 && n < 100 && !segunda ? n : null };
}

const FRECUENCIAS = [[/por mes|mensual/, 'Mensual'], [/por semana|semanal/, 'Semanal'], [/por dia|diario/, 'Diario'], [/por (?:compra|transaccion|operacion|ticket|factura)/, 'Por compra']];

/** "Tope de $8.000 por mes" -> { monto: 8000, frecuencia: 'Mensual' } */
export function leerTope(texto = '') {
  const m = /\btope[^$.\d]{0,60}\$\s*(\d[\d.]*)([^.]{0,40})/i.exec(texto);
  const monto = m ? Number(m[1].replace(/\./g, '')) : 0;
  if (!monto) return null;
  return { monto, frecuencia: FRECUENCIAS.find(([re]) => re.test(normalizar(m[2])))?.[1] ?? null };
}

/** Días que nombra un texto, sin contar los de las excepciones. null = no dice nada de días. */
export function diasEnTexto(texto = '') {
  const t = normalizar(String(texto).replace(/[;]/g, '.')).length ? String(texto) : '';
  const sin = t.split(/(?<=[.;])\s+/).map((o) => o.replace(/\b(?:excepto|salvo|a excepci[oó]n|no (?:es )?(?:v[aá]lid|aplica|incluye))[\s\S]*$/i, '')).join(' ');
  if (/todos los d[ií]as(?! (?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo))/i.test(sin)) return [];
  // Un nombre de comercio como "Domingo Fierro" no es un día: tiene que venir con "los", "de", "a"...
  if (!/\b(?:los|todos|de|dias?|d[ií]as|y|a|cada)\s+(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?)\b/i.test(sin)) return null;
  const d = diasDesdeTexto(sin.replace(/ al? /gi, ' a '));
  return d.length === 7 ? [] : d;
}

const RUBRO_CLUB = [
  [/supermercad|carnicer|almacen|dietetic/, 'supermercados'], [/combustible|estacion(?:es)? de servicio/, 'combustible'], [/farmac|salud|optica|medic/, 'farmacia'],
  [/gastronom|helad|cafe|cervec|vinotec|restaur|bares|\bbar\b|panader|comida|parrill|pizz|confiter|delivery/, 'gastronomia'],
  [/viaje|turism|turistic|hotel|asistencia al viajero|agencias/, 'viajes'], [/automo|vehicul|motos|neumatic|transporte|estacionamiento|cochera/, 'transporte'],
  [/mascota|veterinar/, 'mascotas'], [/belleza|cuidado personal|estetic|peluquer|gimnasio|spa\b/, 'belleza'],
  [/moda|indument|calzado|deporte|marroquin|zapater/, 'indumentaria'], [/hogar|deco|pintur|electro|tecnolog|colchon|computac/, 'hogar'],
  [/entretenim|espectac|cine|teatro/, 'entretenimiento'], [/educac|librer|juguet|curso/, 'educacion'], [/servicio/, 'servicios'], [/regalo|compras/, 'shopping'],
];

/** Rubro por las categorías del club (la más precisa primero) y, si no alcanza, por el nombre. */
export function rubroDe(categorias, nombre) {
  for (const c of categorias) {
    const r = RUBRO_CLUB.find(([re]) => re.test(normalizar(c)));
    if (r) return r[1];
  }
  return inferirRubro(nombre);
}

/** Título: arranca con el descuento aunque el texto del club no lo repita. */
export function armarTitulo(valor, texto, max = 140) {
  const frase = resumir(texto.split(/(?<=[^.]\.)\s+(?=[A-ZÁÉÍÓÚ¡])/)[0] ?? '', max).replace(/^¡([^!]*)!?$/, '$1').replace(/[.\s]+$/, '');
  if (!valor) return frase || 'Beneficio especial';
  if (!frase) return /%/.test(valor) ? `${valor} de descuento` : valor;
  if (leerValor(frase).valor === valor) return frase;
  const seguido = frase.replace(/^\p{L}/u, (l) => l.toLowerCase());
  if (/^de (?:descuento|ahorro|dto)/.test(seguido)) return `${valor} ${seguido}`;
  if (/^(?:en|sobre|para|con) /.test(seguido)) return `${valor}${valor.endsWith('%') ? ' de descuento' : ''} ${seguido}`;
  return `${valor} · ${frase}`;
}

/** Saca de la respuesta de Next.js los textos de datos (self.__next_f.push), sin ejecutar nada. */
export function datosNext(html = '') {
  let r = '';
  for (const m of html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)) {
    try { const a = JSON.parse(m[1]); if (typeof a[1] === 'string') r += a[1]; } catch { /* no era un dato */ }
  }
  return r;
}

/** Next manda los textos largos aparte ("$1c" -> "1c:T5a0,…", con el largo en bytes): devuelve el texto. */
export function textoNext(datos, v) {
  if (v == null || v === '$undefined') return '';
  const ref = /^\$([0-9a-f]+)$/.exec(v)?.[1];
  if (!ref) return String(v).replace(/^\$\$/, '$');
  const m = new RegExp(`(?:^|\\n|[^0-9a-f])${ref}:T([0-9a-f]+),`).exec(datos);
  if (!m) return '';
  return Buffer.from(datos.slice(m.index + m[0].length, m.index + m[0].length + parseInt(m[1], 16))).subarray(0, parseInt(m[1], 16)).toString('utf8').replace(/\uFFFD$/, '');
}

/** El objeto o la lista JSON que empieza justo después de `"clave":`. null si no está o está cortado. */
export function jsonDespuesDe(texto, clave) {
  const i = texto.indexOf(clave);
  if (i < 0) return null;
  const inicio = i + clave.length;
  let nivel = 0;
  let enTexto = false;
  for (let k = inicio; k < texto.length; k++) {
    const c = texto[k];
    if (enTexto) { if (c === '\\') k++; else if (c === '"') enTexto = false; continue; }
    if (c === '"') enTexto = true;
    else if (c === '{' || c === '[') nivel++;
    else if (c === '}' || c === ']') {
      if (--nivel === 0) { try { return JSON.parse(texto.slice(inicio, k + 1)); } catch { return null; } }
    }
  }
  return null;
}

const diasDesde = (fecha, hoy) => (fecha ? (hoy - new Date(`${fecha}T00:00:00Z`)) / 86_400_000 : Infinity);

/**
 * Completa cada comercio con su página, sin pedir todas cada día: primero los nuevos y los que cambiaron en
 * el listado, después un repaso de los más viejos. Lo que no se pide, o falla, sigue con lo que ya había.
 * @param {{ clave: string, huella?: string, base?: any[], pedir: () => Promise<any[]> }[]} items
 *   `pedir` devuelve las promos del comercio y tiene que fallar si la página no se entiende.
 */
export async function conDetalle(items, { anteriores = new Map(), nombre, pausaMs, maxDetalles, maxRepaso = 100, diasRepaso = 30, log = () => {}, hoy = new Date(), pausa = esperar }) {
  const viejas = new Map();
  for (const { verificadaEl, creadaEl, huella, ...p } of anteriores.values()) {
    if (!p.meta?.clave) continue;
    if (!viejas.has(p.meta.clave)) viejas.set(p.meta.clave, []);
    viejas.get(p.meta.clave).push(p);
  }
  const nuevos = [];
  const repaso = [];
  for (const it of items) {
    const v = viejas.get(it.clave);
    if (!v || !v[0].meta.detalleEl || v[0].meta.lista !== (it.huella ?? '')) nuevos.push(it);
    else if (diasDesde(v[0].meta.detalleEl, hoy) >= diasRepaso) repaso.push(it);
  }
  repaso.sort((a, b) => viejas.get(a.clave)[0].meta.detalleEl.localeCompare(viejas.get(b.clave)[0].meta.detalleEl));
  const cola = [...nuevos, ...repaso.slice(0, maxRepaso)].slice(0, maxDetalles);
  const leidas = new Map();
  let seguidas = 0;
  let fallas = 0;
  for (const it of cola) {
    await pausa(pausaMs);
    try {
      const promos = await it.pedir();
      leidas.set(it.clave, promos.map((p) => ({ ...p, meta: { ...p.meta, clave: it.clave, lista: it.huella ?? '', detalle: true, detalleEl: hoy.toISOString().slice(0, 10) } })));
      seguidas = 0;
      if (leidas.size % 50 === 0) log(`  ${nombre}: ${leidas.size}/${cola.length} detalles pedidos`);
    } catch (e) {
      fallas++;
      log(`  ${nombre}: no pude leer ${it.clave}: ${e.message}`);
      if (++seguidas >= 5) { log(`  ${nombre}: cinco fallas seguidas; dejo el resto para la próxima`); break; }
    }
  }
  if (cola.length && !leidas.size && fallas) throw new Error(`${nombre}: no se pudo leer ningún detalle`);
  const faltan = nuevos.filter((it) => !leidas.has(it.clave)).length;
  if (faltan) log(`  ${nombre}: quedan ${faltan} comercios por completar; siguen en las próximas corridas`);
  return { promos: items.flatMap((it) => leidas.get(it.clave) ?? viejas.get(it.clave) ?? it.base ?? []), fallas };
}
