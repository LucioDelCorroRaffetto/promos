// Fuente: Coto (coto.com.ar/descuentos) — calendario de descuentos y cuotas por banco/billetera.
// La página es una app Angular que pide un único JSON público, sin login ni cookies:
//   /rest/model/atg/actors/cProfileActor/getPromocionesMulticanal?enviroment=ag
// -> result.promocionesDigitales (coto.com.ar) y result.promocionesSucursalesFisicas (sucursales).
// robots.txt de coto.com.ar solo prohíbe ?_DARGS, global/, myaccount/, imágenes y ?_dyncharset: /rest está permitido.
// Son ~80 promos (2 listas) de ~20 entidades: bancos, Naranja X, Mercado Pago, MODO, Personal Pay, ANSES...
// La entidad sale del nombre del logo ("logo_naranjax2.png") y, si no alcanza, de la descripción.
import { esperar } from './http.js';
import { inferirRubro } from '../modelo.js';
import { hoyAR, normalizar } from '../texto.js';
import { entidadDesdeTexto, mediosDesdeTexto, topeDesdeTexto, fechasDesdeTexto } from './entidades-texto.js';

const HOST = 'https://www.coto.com.ar';
const API = `${HOST}/rest/model/atg/actors/cProfileActor/getPromocionesMulticanal?enviroment=ag`;
const WEB = `${HOST}/descuentos`;
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'coto', entidad: 'coto', nombre: 'Coto (descuentos bancarios)', pausaMs: 1_000 };

/** Día de Coto (1 = domingo, 2 = lunes ... 7 = sábado) -> 1 = lunes ... 7 = domingo. */
export const diaCoto = (id) => (Number(id) === 1 ? 7 : Number(id) - 1);

/** "20 CUOTAS SIN INTERÉS" / "3-6-9-12 cuotas sin interés" -> máximo de cuotas. */
export function leerCuotasCoto(...textos) {
  let max = null;
  for (const t of textos) {
    const m = /((?:\d{1,2}\s*-\s*)*\d{1,2})\s*cuotas\s+sin\s+inter/i.exec(String(t ?? ''));
    if (m) for (const n of m[1].split('-').map(Number)) if (n > 1 && (max === null || n > max)) max = n;
  }
  return max;
}

/** "Vigencia del 01/12 al 31/12/2026" -> { desde, hasta } (el año del "desde" se toma del "hasta"). */
export function vigenciaCoto(texto = '') {
  const s = String(texto ?? '');
  const m = /del?\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s+al\s+(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i.exec(s);
  if (m) {
    const anioH = m[6].length === 2 ? `20${m[6]}` : m[6];
    let anioD = m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : anioH;
    if (!m[3] && Number(m[2]) > Number(m[5])) anioD = String(Number(anioH) - 1); // "del 01/12 al 31/01/2027"
    return { desde: `${anioD}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, hasta: `${anioH}-${m[5].padStart(2, '0')}-${m[4].padStart(2, '0')}` };
  }
  const f = fechasDesdeTexto(s);
  return { desde: f.length > 1 ? f[0] : null, hasta: f.length ? f[f.length - 1] : null };
}

/** Fecha de la API (null, 'dd/mm/aaaa' o epoch ms) -> 'YYYY-MM-DD' | null. */
function fechaApi(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return new Date(v).toISOString().slice(0, 10);
  return fechasDesdeTexto(String(v))[0] ?? (/^\d{4}-\d{2}-\d{2}/.test(v) ? String(v).slice(0, 10) : null);
}

/** Entidad de una promo de Coto: logo, después descripción; "Comunidad" y "Jubilados" son de Coto / todos. */
export function entidadCoto(p) {
  const logo = String(p.icono ?? '').replace(/\.(png|jpe?g|svg|webp)$/i, '').replace(/^logo_/i, '');
  if (/jubilados/i.test(logo)) return 'todos';
  if (/beneficios_anses|anses/i.test(logo)) return 'anses';
  return entidadDesdeTexto(logo, p.descripcion) ?? 'todos';
}

/**
 * @param {object} p   DtoPromocion de la API
 * @param {'digital'|'sucursal'} canal
 */
export function convertir(p, canal = 'digital') {
  const entidad = entidadCoto(p);
  const texto = String(p.textoDescuento ?? '').trim();
  const desc = String(p.descripcion ?? '').trim();
  const obs = String(p.observacion ?? '').trim();
  const pct = /(\d{1,3})\s*%/.exec(texto);
  const cuotas = leerCuotasCoto(texto, desc);
  const dias = [...new Set((p.dias ?? []).map((d) => diaCoto(d.id)).filter((d) => d >= 1 && d <= 7))].sort((a, b) => a - b);
  const vig = vigenciaCoto(obs);
  const medios = new Set(mediosDesdeTexto(desc));
  medios.add(canal === 'digital' ? 'online' : 'presencial');
  if (entidad === 'modo') medios.add('qr-modo');
  const jubilados = /jubilados/i.test(p.icono ?? '');
  // "Productos seleccionados de Electrodomésticos, ferretería..." -> rubro hogar; si no, supermercado.
  const rubro = /electrodom|ferreter|muebl|colchon/i.test(`${desc} ${obs}`) ? inferirRubro('electro') : inferirRubro('supermercado');
  return {
    id: `coto:${canal === 'digital' ? 'd' : 's'}${p.id}`,
    entidad,
    comercio: canal === 'digital' ? 'Coto Digital' : 'Coto',
    rubro,
    titulo: [texto.charAt(0) + texto.slice(1).toLowerCase(), desc].filter(Boolean).join(' · '),
    descuentoPct: pct ? Number(pct[1]) : null,
    cuotas,
    tope: /sin (tope|limite)/i.test(normalizar(obs)) ? null : topeDesdeTexto(obs),
    dias: dias.length === 7 ? [] : dias,
    desde: fechaApi(p.vigenciaDesde) ?? vig.desde,
    hasta: fechaApi(p.vigenciaHasta) ?? vig.hasta,
    medios: [...medios],
    condiciones: [jubilados ? 'Para jubilados y pensionados.' : '', obs].filter(Boolean).join(' '),
    url: WEB,
    fuente: 'coto',
    meta: { canal, banco: p.banco ?? null, logo: p.icono ?? null, formaPago: p.formaPago ?? null },
  };
}

/** Promos de la respuesta de la API (digitales + sucursales), sin las vencidas. */
export function promosDesdeRespuesta(j, hoy = hoyAR()) {
  if (String(j?.codigoError ?? '0') !== '0' || !j?.result) throw new Error(`Coto: respuesta con error ${j?.codigoError} ${j?.mensajeError ?? ''}`);
  const dig = j.result.promocionesDigitales ?? [];
  const suc = j.result.promocionesSucursalesFisicas ?? [];
  return [...dig.map((p) => convertir(p, 'digital')), ...suc.map((p) => convertir(p, 'sucursal'))]
    .filter((p) => (p.descuentoPct || p.cuotas) && (!p.hasta || p.hasta >= hoy));
}

/** Un solo pedido: `maxPaginas` y `anteriores` no se usan. */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {} } = {}) {
  void maxPaginas; void anteriores;
  let j;
  for (let intento = 0; ; intento++) {
    try {
      const r = await fetch(API, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`Coto: HTTP ${r.status}`);
      j = await r.json();
      break;
    } catch (e) {
      if (intento >= 2) throw e;
      await esperar(2000 * (intento + 1));
    }
  }
  const promos = promosDesdeRespuesta(j);
  log(`  coto: ${(j.result.promocionesDigitales ?? []).length} digitales + ${(j.result.promocionesSucursalesFisicas ?? []).length} sucursales, ${promos.length} promos vigentes`);
  return { promos, completa: promos.length > 0 };
}
