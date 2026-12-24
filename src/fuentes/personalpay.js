// Fuente: Personal Pay (personal.com.ar/pay/beneficios; personalpay.com.ar redirige ahí).
// La página es Next.js y trae todos los beneficios embebidos en <script id="__NEXT_DATA__">
// (props.pageProps.onDemandProps.initialBenefits.data.benefits): un solo pedido HTML por corrida.
// robots.txt de personal.com.ar permite /pay/beneficios (prohíbe /_next/, /checkout, /cart, etc.).
import { leerPorcentaje, montoONull } from './comun.js';
import { inferirRubro } from '../modelo.js';
import { diasDesdeTexto, normalizar } from '../texto.js';

const WEB = 'https://www.personal.com.ar/pay/beneficios';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'personalpay', entidad: 'personalpay', nombre: 'Personal Pay', pausaMs: 1_000 };

/** Medio de pago de Personal Pay -> id corto. */
export function medio(nombre = '') {
  const t = normalizar(nombre);
  if (/nfc|sin contacto/.test(t)) return 'nfc';
  if (/qr/.test(t)) return 'qr';
  if (/debito automatico/.test(t)) return 'debito-automatico';
  if (/dinero en cuenta/.test(t)) return 'dinero-en-cuenta';
  if (/cupon/.test(t)) return 'cupon';
  if (/tarjeta visa|visa/.test(t)) return 'visa';
  if (/app/.test(t)) return 'app';
  return t.replace(/\s+/g, '-');
}

/** Nivel "Todos los usuarios" (o el primero) -> tope { monto, frecuencia }. */
export function leerTope(b) {
  const nivel = (b.levels ?? []).find((l) => l.code === 'LVL00') ?? b.levels?.[0] ?? {};
  const m = /\$\s*([\d.]+)/.exec(String(nivel.limitAmount ?? b.limitAmount ?? ''));
  const monto = m ? montoONull(m[1].replace(/\./g, '')) : null;
  if (!monto) return null;
  const t = normalizar(`${nivel.typeLimit ?? ''} ${nivel.renewal ?? ''}`);
  const frecuencia = /semana|se renueva los/.test(t) ? 'Semanal'
    : /mes/.test(t) ? 'Mensual'
    : /dia/.test(t) ? 'Diario'
    : /vigente/.test(t) ? 'Por vigencia'
    : null;
  return { monto, frecuencia };
}

/** Saca el listado de beneficios del HTML. */
export function beneficiosDesdeHtml(html) {
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error('Personal Pay: la página no trae __NEXT_DATA__');
  const lista = JSON.parse(m[1])?.props?.pageProps?.onDemandProps?.initialBenefits?.data?.benefits;
  if (!Array.isArray(lista)) throw new Error('Personal Pay: no encontré los beneficios en __NEXT_DATA__');
  return lista;
}

export function convertir(b) {
  const comercio = String(b.title ?? '').trim();
  const valor = String(b.benefitValue ?? b.discounts ?? '').trim();
  const titulo = [valor, b.name ? `en ${String(b.name).trim()}` : '', b.description ? `· ${String(b.description).trim()}` : '']
    .filter(Boolean).join(' ');
  const rubroTexto = normalizar(b.heading) === 'otro' ? '' : String(b.heading ?? '');
  const dias = diasDesdeTexto((b.days ?? []).join(', '));
  return {
    id: `personalpay:${b.id}`,
    entidad: 'personalpay',
    comercio,
    rubro: inferirRubro(rubroTexto, comercio, b.description ?? ''),
    titulo,
    descuentoPct: leerPorcentaje(b.discounts ?? valor) ?? null,
    cuotas: null,
    tope: leerTope(b),
    dias: dias.length === 7 ? [] : dias,
    desde: null,
    hasta: b.dueDate ? String(b.dueDate).slice(0, 10) : null,
    medios: [...new Set((b.paymentMethods ?? []).map((p) => medio(p.name)))],
    condiciones: [b.subtitle, b.legal].map((t) => String(t ?? '').trim()).filter(Boolean).join(' ') || null,
    url: WEB,
    fuente: 'personalpay',
    meta: { tipo: b.typeCode ?? null, canal: b.channelName ?? null, ...(b.partnerImage ? { logo: b.partnerImage } : {}) },
  };
}

export async function leer({ log = () => {} } = {}) {
  const r = await fetch(WEB, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`Personal Pay: HTTP ${r.status}`);
  const lista = beneficiosDesdeHtml(await r.text());
  const promos = lista.map(convertir).filter((p) => p.comercio && p.titulo);
  log(`personalpay: ${lista.length} beneficios en la página, ${promos.length} promos`);
  return { promos, completa: promos.length > 0 };
}
