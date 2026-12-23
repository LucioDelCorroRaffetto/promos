// Fuente: Banco Provincia — beneficios de Cuenta DNI (bancoprovincia.com.ar/cuentadni).
// La página de beneficios es HTML armado en el servidor: cada tarjeta trae un id "slug-NNN".
// El detalle de cada beneficio sale de la misma API JSON que usa el popup "Conocé más"
// (/cuentadni/Home/GetBeneficioData2?idBeneficio=NNN). Son ~25 beneficios: 1 pedido por cada uno.
// robots.txt de bancoprovincia.com.ar: "User-agent: * / Disallow:" (no prohíbe nada).
import { getJSON, esperar } from './http.js';
import { leerPorcentaje, leerCuotas, montoONull } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { diasDesdeTexto, hoyAR } from '../texto.js';

const HOST = 'https://www.bancoprovincia.com.ar';
const LISTADO = `${HOST}/cuentadni/contenidos/cdniBeneficios/`;
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'provincia', entidad: 'provincia', nombre: 'Banco Provincia (Cuenta DNI)', pausaMs: 1_000 };

/** Slugs de la página -> nombre del comercio (los títulos son genéricos: "¡Al super con Cuenta DNI!"). */
const COMERCIOS = {
  dia: 'Día',
  carrefour: 'Carrefour',
  laanonima: 'La Anónima',
  changomas: 'ChangoMás',
  supermercadocoto: 'Coto',
  coto: 'Coto',
  supercoop: 'Supercoop',
  cooperativaobrera: 'Cooperativa Obrera',
  nini: 'Nini',
  supermercados_martesymiercoles: 'Supermercados adheridos',
  josimar: 'Supermercados Josimar',
  especialypf: 'YPF Full',
  viajesqr: 'Colectivos y subtes (QR)',
  farmaciasyperfumerias: 'Farmacias y perfumerías adheridas',
  beneficio_librerias: 'Librerías adheridas',
  petshopyvet: 'Veterinarias y tiendas de mascotas adheridas',
  comerciosdebarrio: 'Comercios de barrio adheridos',
  '1317cercania': 'Comercios de barrio adheridos',
  '1317gastronomia': 'Gastronomía adherida',
  especialgastronomia: 'Gastronomía adherida',
  feriasymercados: 'Ferias y Mercados Bonaerenses',
  beneficiouniversidades: 'Comercios universitarios adheridos',
  especiallocalidades: 'Comercios de tu localidad',
  tarjeteaconcuentadni: 'Comercios adheridos',
  marcasdestacadas: 'Marcas adheridas',
};

const decodificar = (s = '') =>
  String(s)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Lee las tarjetas de la página de beneficios: [{ id, slug, titulo, diasTexto, href }]. */
export function leerListado(html = '') {
  const items = [];
  const re = /<a\s*(?:href=["']?([^"'\s>]+)["']?)?\s*>\s*<div class="callModalCDNI[^"]*"\s+id="([^"]+)-(\d+)"([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const [, href, slug, id, cuerpo] = m;
    const titulo = /class="tituloBeneficio">([^<]*)</.exec(cuerpo)?.[1];
    const diasTexto = /class="BEN_CON_dias">([^<]*)</.exec(cuerpo)?.[1];
    items.push({ id, slug, titulo: decodificar(titulo), diasTexto: decodificar(diasTexto), href: href || null });
  }
  return items;
}

/** "/Date(1798772400000)/" -> 'YYYY-MM-DD' en hora argentina. */
export function fechaNet(s) {
  const ms = /\/Date\((-?\d+)\)\//.exec(String(s ?? ''))?.[1];
  return ms ? hoyAR(new Date(Number(ms))) : null;
}

/** "Tope de reintegro: $8.000 por semana y por persona" -> { monto: 8000, frecuencia: 'Semanal' } */
export function leerTope(...textos) {
  for (const t of textos) {
    if (!t) continue;
    const m = /tope[^$]{0,40}\$\s*([\d.]+)(?:[^.]{0,30}?por\s+(semana|mes|d[ií]a|vigencia|transacci[oó]n|compra))?/i.exec(t);
    if (m) {
      const frec = { semana: 'Semanal', mes: 'Mensual', dia: 'Diario', día: 'Diario', vigencia: 'Por vigencia', compra: 'Por compra' }[(m[2] ?? '').toLowerCase()]
        ?? (/transacci/i.test(m[2] ?? '') ? 'Por compra' : null);
      return { monto: montoONull(m[1].replace(/\./g, '')), frecuencia: frec };
    }
  }
  return null;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MES = MESES.join('|');
const iso = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const ultimoDia = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();

/**
 * Vigencia real según el legal ("VÁLIDA ... ENTRE EL 1 DE OCTUBRE Y EL 31 DE DICIEMBRE DE 2026",
 * "los martes de diciembre del 2026", "hasta el 31 de diciembre de 2026"...). Las fechas del JSON
 * (fecha_desde/fecha_hasta) son de publicación de la tarjeta y no coinciden con el legal.
 * @returns {{desde: string|null, hasta: string|null}|null}
 */
export function vigenciaDesdeLegal(legal = '') {
  const t = String(legal).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
  const i = t.search(/valid[oa]/);
  if (i < 0) return null;
  const v = t.slice(i, i + 350);
  // "del 01 de septiembre al 29 de diciembre 2026" / "desde el 1 hasta el 31 de diciembre de 2026" / "entre el 1 de octubre y el 31 de diciembre de 2026"
  let m = new RegExp(`(?:del|desde el|entre el) (\\d{1,2})(?: de (${MES}))?(?: de (\\d{4}))? (?:al|hasta el|y el) (\\d{1,2}) de (${MES}),?(?: de| del)? (\\d{4})`).exec(v);
  if (m) {
    const a2 = Number(m[6]);
    const m2 = MESES.indexOf(m[5]) + 1;
    const m1 = m[2] ? MESES.indexOf(m[2]) + 1 : m2;
    const a1 = m[3] ? Number(m[3]) : m1 > m2 ? a2 - 1 : a2;
    return { desde: iso(a1, m1, Number(m[1])), hasta: iso(a2, m2, Number(m[4])) };
  }
  // "hasta el 31 de diciembre de 2026"
  m = new RegExp(`hasta el (\\d{1,2}) de (${MES}),?(?: de| del)? (\\d{4})`).exec(v);
  if (m) return { desde: null, hasta: iso(Number(m[3]), MESES.indexOf(m[2]) + 1, Number(m[1])) };
  // "de noviembre y diciembre del 2026" / "del mes de diciembre de 2026" / "de diciembre 2026"
  m = new RegExp(`(?:de|del mes de) (${MES})(?: y (${MES}))?,?(?: de| del)? (\\d{4})`).exec(v);
  if (m) {
    const a = Number(m[3]);
    const m1 = MESES.indexOf(m[1]) + 1;
    const m2 = m[2] ? MESES.indexOf(m[2]) + 1 : m1;
    return { desde: iso(m1 > m2 ? a - 1 : a, m1, 1), hasta: iso(a, m2, ultimoDia(a, m2)) };
  }
  return null;
}

/** 'bajo el nombre de “MAYORISTA NINI”' -> 'Mayorista Nini' */
function comercioDesdeLegal(legal = '') {
  const m = /bajo el nombre de\s*[“"]([^”"]{2,40})[”"]/i.exec(legal);
  return m ? m[1].toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : null;
}

function medios(b, condiciones) {
  // Los legales mencionan "QR de Mercado Pago" y "tarjeta de crédito" para EXCLUIRLOS: se sacan antes de buscar.
  const todo = [b.titulo, b.subtitulo, b.bajada, b.legal, ...condiciones].join(' ')
    .replace(/qr de mercado pago/gi, '')
    .replace(/(no aplica|ni (a )?las abonadas)[^.]*/gi, '');
  const m = ['cuenta-dni'];
  if (/\bqr\b/i.test(todo)) m.push('qr');
  const nfc = /\bnfc\b|sin contacto/i.test(todo);
  if (nfc) m.push('nfc');
  if (b.tipo === 2 || (nfc && /visa cr[eé]dito/i.test(todo))) m.push('credito');
  return m;
}

/**
 * Convierte la respuesta de GetBeneficioData2 (`Entity`) en Promo.
 * `extra` = datos de la tarjeta del listado ({ slug, diasTexto, href }), opcionales.
 * @returns {import('../modelo.js').Promo}
 */
export function convertir(x, extra = {}) {
  const b = x.Beneficio ?? {};
  const slug = b.url || extra.slug || '';
  const condiciones = (x.Condiciones ?? []).slice().sort((a, c) => (a.orden ?? 0) - (c.orden ?? 0)).map((c) => c.texto?.trim()).filter(Boolean);
  const categoria = (x.Rubros ?? []).map((r) => r.nombre).join(', ');
  const titulo = (b.titulo ?? '').trim();
  const comercio = COMERCIOS[slug] ?? comercioDesdeLegal(b.legal) ?? titulo;
  const vig = vigenciaDesdeLegal(b.legal);
  const esCuotas = b.tipo === 2;
  const tope = /sin tope/i.test(`${b.bajada} ${b.subtitulo}`) ? null : leerTope(b.bajada, b.subtitulo, b.legal);
  const pagina = b.urlPagina || extra.href;
  return {
    id: `provincia:${b.id}`,
    entidad: 'provincia',
    comercio,
    rubro: inferirRubro(categoria, comercio, slug),
    titulo: [titulo, b.subtitulo].filter(Boolean).join(' — '),
    descuentoPct: esCuotas ? null : (Number(b.porcentaje) || leerPorcentaje(b.bajada)),
    cuotas: esCuotas ? (Number(b.porcentaje) || leerCuotas(b.legal)) : null,
    tope,
    dias: diasDesdeTexto(b.titulo_fecha || extra.diasTexto || ''),
    desde: vig?.desde ?? fechaNet(b.fecha_desde),
    hasta: vig?.hasta ?? fechaNet(b.fecha_hasta),
    medios: medios(b, condiciones),
    condiciones: [b.bajada, ...condiciones].filter(Boolean).join(' ').trim(),
    url: pagina
      ? new URL(pagina, HOST).href
      : `${LISTADO}${slug ? `#${slug}` : ''}`,
    fuente: 'provincia',
  };
}

async function getHTML(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  return res.text();
}

/**
 * Lee la página de beneficios de Cuenta DNI y el detalle de cada uno.
 * No hay paginado: `maxPaginas` limita cuántos detalles se piden (para pruebas rápidas).
 */
export async function leer({ maxPaginas = Infinity, anteriores, log = () => {} } = {}) {
  const listado = leerListado(await getHTML(LISTADO));
  if (!listado.length) throw new Error('Provincia: la página de beneficios no trajo tarjetas (¿cambió el HTML?)');
  log(`  provincia: ${listado.length} beneficios en la página`);

  const promos = [];
  let leidos = 0;
  let fallas = 0;
  for (const item of listado) {
    if (leidos >= maxPaginas) break;
    leidos++;
    await esperar(info.pausaMs);
    try {
      const j = await getJSON(`${HOST}/cuentadni/Home/GetBeneficioData2?idBeneficio=${item.id}`);
      if (!j?.Success || !j.Entity?.Beneficio) throw new Error(j?.Message || 'respuesta vacía');
      if (j.Entity.Beneficio.oculto === 1) continue;
      promos.push(convertir(j.Entity, item));
    } catch (e) {
      fallas++;
      log(`  provincia: no pude leer el beneficio ${item.id}: ${e.message}`);
      const vieja = anteriores?.get?.(`provincia:${item.id}`);
      if (vieja) {
        const { verificadaEl, creadaEl, huella, ...resto } = vieja;
        promos.push(resto);
      }
    }
  }
  log(`  provincia: ${promos.length} promos`);
  return { promos, completa: leidos >= listado.length && fallas === 0 };
}
