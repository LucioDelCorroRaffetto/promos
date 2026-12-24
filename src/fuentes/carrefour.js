// Fuente: Carrefour (carrefour.com.ar/descuentos-bancarios) — calendario de descuentos por banco/billetera.
// La página es VTEX IO: el bloque "BanksPromotions" (app valtech.carrefourar-bank-promotions) pide al
// GraphQL público de la tienda, sin login ni cookies, tres consultas persistidas:
//   GetPromotions (≈ 30 promos con %/cuotas, días, vigencia, sucursales y legales), GetBanks y GetCards
//   (para saber qué banco o billetera es cada una).
// Es la fuente automática que encontramos con promos de Mercado Pago (QR con dinero en cuenta, cuotas con
// la tarjeta de crédito MP); trae también MODO, Cuenta DNI, Patagonia, Naranja X, Carrefour Banco, etc.
// robots.txt prohíbe /img, /account, /login, /checkout, /busca, /quick-view, /espiar, /buscapagina,
// /*?_q y /folletos-new/: /_v/segment/graphql está permitido. 3 pedidos por corrida (5 si cambió el hash).
// Si la app se actualiza y cambian los hashes, se buscan de nuevo en el JS público del bloque.
import { esperar } from './http.js';
import { montoONull } from './comun.js';
import { inferirRubro, ENTIDADES } from '../modelo.js';
import { hoyAR, normalizar } from '../texto.js';

const BASE = 'https://www.carrefour.com.ar';
const WEB = `${BASE}/descuentos-bancarios`;
const APP = 'valtech.carrefourar-bank-promotions@0.x';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const info = { id: 'carrefour', entidad: 'mercadopago', nombre: 'Carrefour (descuentos bancarios)', pausaMs: 1_200 };

/** Hashes de las consultas persistidas (app 0.5.1, dic-2026). */
export const HASHES = {
  GetPromotions: 'a0d4b1a173de19eaa40b6dc09774b09b05873b4a9a4f25bc7714130ae3207526',
  GetBanks: 'ec15e6352dbd418f300080e9f8f60fc61d90731cbcd4ff9da4501d4e6d8355f1',
  GetCards: '2d8800b71220bc96a96d80a6f0ce682e9398d5bcb95db40b276a99310ca2b9b3',
};

/**
 * Nombre de banco/tarjeta/logo de Carrefour -> id de ENTIDADES (src/modelo.js).
 * 'carrefour' (Carrefour Banco / Cuenta Digital / Mi Carrefour), 'clublanacion', 'anses' (Mi Carrefour +
 * ANSES / mayores de 60) y 'todos' (todos los medios de pago) todavía no están en ENTIDADES: las promos
 * se guardan igual (la web muestra el id hasta que se den de alta; ver ENTIDADES_FALTANTES).
 */
const REGLAS = [
  ['mercadopago', /\bmercado ?pago\b/],
  ['modo', /\bmodo\b/],
  ['naranjax', /\bnaranja/],
  ['provincia', /\bcuenta ?dni\b|\bprovincia\b/],
  ['carrefour', /\bcarrefour\b|\bcuenta digital\b|\bmi carrefour\b|\bcrf\b|\bmicrf\b/],
  ['clublanacion', /\bclub la ?nacion\b|\bclub lanacion\b/],
  ['nacion', /\bnacion\b|\bbna\b/],
  ['galicia', /\bgalicia\b/],
  ['bbva', /\bbbva\b|\bfrances\b/],
  ['santander', /\bsantander/],
  ['macro', /\bmacro\b/],
  ['supervielle', /\bsuperv(i)?elle\b|\bsuperville\b/],
  ['ciudad', /\bciudad\b/],
  ['credicoop', /\bcredicoop\b/],
  ['patagonia', /\bpatagonia\b/],
  ['hipotecario', /\bhipotecario\b/],
  ['icbc', /\bicbc\b/],
  ['comafi', /\bcomafi\b/],
  ['uala', /\buala\b/],
  ['personalpay', /\bpersonal ?pay\b/],
  ['prex', /\bprex\b/],
  ['binance', /\bbinance\b/],
];

export const ENTIDADES_FALTANTES = [
  { id: 'carrefour', nombre: 'Carrefour Banco / Mi Carrefour', tipo: 'comercio' },
  { id: 'clublanacion', nombre: 'Club La Nación', tipo: 'club' },
  { id: 'anses', nombre: 'ANSES (jubilados, AUH, prestaciones)', tipo: 'programa' },
  { id: 'todos', nombre: 'Todos los medios de pago', tipo: 'otro' },
].filter((e) => !ENTIDADES.some((x) => x.id === e.id));
const CONOCIDAS = new Set([...REGLAS.map(([id]) => id), 'anses', 'todos']);

/** Primera entidad reconocida en los textos (en orden), o null. */
export function entidadDesdeTexto(...textos) {
  for (const texto of textos) {
    if (!texto || texto === 'null') continue;
    const t = normalizar(String(texto).replace(/[_.-]/g, ' ').replace(/\.(webp|png|jpe?g|svg)$/i, ''));
    for (const [id, re] of REGLAS) if (re.test(t)) return id;
  }
  return null;
}

/** [{fields:[{key,value}]}] -> objetos planos, con "null"/"true"/"false" convertidos. */
export function aplanar(docs = []) {
  return docs.map((d) => Object.fromEntries((d?.fields ?? []).map(({ key, value }) => [
    key, value === 'null' ? null : value === 'true' ? true : value === 'false' ? false : value,
  ])));
}

/** "2027-01-01T00:00:00+00:00" como fin de vigencia = hasta el día anterior inclusive. */
export function fechaHasta(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(s ?? ''));
  if (!m) return null;
  if (m[4] === '00' && m[5] === '00') {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  return `${m[1]}-${m[2]}-${m[3]}`;
}
const fechaDesde = (s) => /^(\d{4}-\d{2}-\d{2})/.exec(String(s ?? ''))?.[1] ?? null;

/** "HASTA EL 31/12/2026" en el legal (más preciso que active_to, que suele ser el 1° del mes siguiente). */
export function hastaEnLegal(legal = '') {
  const m = /hasta el (\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(String(legal ?? ''));
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

/** "TOPE DE DESCUENTO DE $10.000 POR SEMANA", "tope 10.000 por banco por mes"; "sin tope" -> null. */
export function leerTope(...textos) {
  for (const texto of textos) {
    const s = String(texto ?? '').replace(/\s+/g, ' ');
    // "Tope de devolución (POR MES Y POR CUENTA) $10.000", "tope de $20.000 por evento", "tope 10.000 por mes"
    const m = /tope\b([^$\d.;]{0,60})\$?\s*(\d[\d.]*\d|\d)([^;]{0,60})/i.exec(s);
    if (!m) continue;
    const monto = montoONull(m[2].replace(/\./g, ''));
    if (!monto || monto < 100) continue;
    const r = normalizar(`${m[1]} ${m[3].split('.')[0]}`);
    const frecuencia = /semana/.test(r) ? 'Semanal' : /\bmes\b|mensual/.test(r) ? 'Mensual'
      : /\bdia\b|diari/.test(r) ? 'Diario' : /compra|transaccion|ticket|evento/.test(r) ? 'Por compra' : null;
    return { monto, frecuencia };
  }
  return null;
}

/** "Mínimo compra: 20.000", "EN COMPRAS A PARTIR DE LOS $150.000" -> número */
export function compraMinima(...textos) {
  for (const texto of textos) {
    const m = /(?:m[ií]nimo(?: de)? compra:?|compras? a partir de(?: los)?)\s*\$?\s*(\d[\d.]*)/i.exec(String(texto ?? ''));
    const n = m ? montoONull(m[1].replace(/\./g, '')) : null;
    if (n) return n;
  }
  return null;
}

const CLAVES_DIA = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const FORMATOS = [['hyper', 'Hipermercados'], ['market', 'Market'], ['express', 'Express'], ['maxi', 'Maxi'], ['ecommerce', 'carrefour.com.ar']];

/**
 * Promo de GetPromotions (ya aplanada) -> Promo, o null si no sirve (inactiva, sin % ni cuotas,
 * o de una entidad que no está en ENTIDADES).
 * @param {object} x promo
 * @param {{bancos?: Map<string,string>, tarjetas?: Map<string,string>}} [catalogos] id -> nombre
 */
export function convertir(x, { bancos = new Map(), tarjetas = new Map() } = {}) {
  if (!x || x.active === false) return null;
  const banco = bancos.get(x.idBank) ?? null;
  const tarjeta = tarjetas.get(x.idCard) ?? null;
  const logos = ['img_card', 'img_card_2', 'img_card_3', 'img_card_4', 'img_card_5', 'img_card_6'].map((k) => x[k]);
  // Banco > logos > tarjeta: "Visa" como tarjeta no dice quién paga; el logo "patagonia.webp" sí.
  const entidad = /todos los medios/i.test(x.title ?? '') ? 'todos'
    : /anses/i.test(logos.filter(Boolean).join(' ')) ? 'anses'
    : entidadDesdeTexto(banco, ...logos, tarjeta, x.title);
  if (!entidad || !CONOCIDAS.has(entidad)) return null;

  const descuentoPct = Number(x.discount_percentage) || null;
  const cuotas = Number(x.discounts_amount_installments) || null;
  if (!descuentoPct && !cuotas) return null;

  const legal = String(x.legal ?? '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  const sub = String(x.sub_title ?? '').trim();
  const t = normalizar(`${x.title} ${sub} ${legal}`);
  // Medios: del título y el subtítulo (el legal nombra tarjetas también para excluirlas).
  const corto = normalizar(`${x.title} ${sub}`);
  const dias = CLAVES_DIA.map((k, i) => (x[k] ? i + 1 : 0)).filter(Boolean);
  const desde = fechaDesde(x.active_from);
  const hastaApi = fechaHasta(x.active_to);
  const hastaLegal = hastaEnLegal(legal);
  const hasta = hastaLegal && (!hastaApi || hastaLegal <= hastaApi) ? hastaLegal : hastaApi;

  const medios = new Set();
  if (entidad === 'mercadopago') medios.add(/\bqr\b/.test(t) ? 'qr-mercadopago' : 'mercadopago');
  if (entidad === 'modo' || /\bmodo\b/.test(t)) medios.add('qr-modo');
  if (entidad === 'mercadopago' && /dinero en cuenta/.test(t)) medios.add('dinero-en-cuenta');
  if (/tarjetas? de credito|credito visa|debito y credito|credito de/.test(corto) || (cuotas && entidad !== 'modo')) medios.add('credito');
  if (/tarjetas? de debito|debito y/.test(corto)) medios.add('debito');
  if (/\bvisa\b/.test(corto)) medios.add('visa');
  if (/mastercard/.test(corto)) medios.add('mastercard');
  if (/american express|\bamex\b/.test(corto)) medios.add('amex');

  const formatos = FORMATOS.filter(([k]) => x[k]).map(([, n]) => n);
  const tope = /sin tope/.test(normalizar(`${x.title} ${sub}`)) ? null : leerTope(sub, legal);
  const min = compraMinima(sub, legal);
  const tituloBase = String(x.title ?? '').replace(/\s+/g, ' ').trim();

  return {
    id: `carrefour:${x.id}`,
    entidad,
    comercio: 'Carrefour',
    rubro: inferirRubro('supermercado'),
    titulo: `${tituloBase}${/carrefour/i.test(tituloBase) ? '' : ' (Carrefour)'}`,
    descuentoPct,
    cuotas,
    tope,
    dias: dias.length === 7 ? [] : dias,
    desde,
    hasta,
    medios: [...medios],
    condiciones: [
      sub ? (/[.!?]$/.test(sub) ? sub : `${sub}.`) : '',
      x.validText ? `Días: ${String(x.validText).trim()}.` : '',
      formatos.length && formatos.length < FORMATOS.length ? `Válido en: ${formatos.join(', ')}.` : '',
      min && !/m[ií]nimo/i.test(sub) ? `Compra mínima $${min.toLocaleString('es-AR')}.` : '',
      /no acumulable/.test(t) ? 'No acumulable con otras promociones.' : '',
    ].filter(Boolean).join(' '),
    url: WEB,
    fuente: 'carrefour',
    meta: { banco, tarjeta, formatos, orden: Number(x.order) || 0 },
  };
}

/** Respuestas de GraphQL -> { promos, completa }. Sin red. */
export function desdeRespuestas({ promociones, bancos = [], tarjetas = [] }, { hoy = hoyAR(), log = () => {} } = {}) {
  const mapa = (docs) => new Map(aplanar(docs).map((d) => [d.id, d.name]));
  const catalogos = { bancos: mapa(bancos), tarjetas: mapa(tarjetas) };
  const lista = aplanar(promociones);
  const promos = new Map();
  const sinEntidad = new Set();
  for (const x of lista) {
    const p = convertir(x, catalogos);
    if (!p) {
      if (x.active !== false) {
        const e = entidadDesdeTexto(catalogos.bancos.get(x.idBank), x.img_card, x.img_card_2, catalogos.tarjetas.get(x.idCard), x.title);
        if (!e || !CONOCIDAS.has(e)) sinEntidad.add(e ?? (x.title ?? '?').slice(0, 30));
      }
      continue;
    }
    if (p.hasta && p.hasta < hoy) continue;
    promos.set(p.id, p);
  }
  log(`  carrefour: ${lista.length} promos en la API, ${promos.size} vigentes${sinEntidad.size ? ` · descartadas (entidad sin alta): ${[...sinEntidad].join(', ')}` : ''}`);
  return { promos: [...promos.values()], completa: true };
}

async function pedir(url, accept) {
  let ultimo;
  for (let intento = 0; intento <= 2; intento++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: accept }, signal: AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
      return await res.text();
    } catch (e) {
      ultimo = e;
      if (intento < 2) await esperar(2000 * (intento + 1));
    }
  }
  throw ultimo;
}

export function urlConsulta(operacion, hash) {
  const ext = { persistedQuery: { version: 1, sha256Hash: hash, sender: APP, provider: APP } };
  const q = new URLSearchParams({
    workspace: 'master', maxAge: 'short', appsEtag: 'remove', domain: 'store', locale: 'es-AR',
    operationName: operacion, variables: '{}', extensions: JSON.stringify(ext),
  });
  return `${BASE}/_v/segment/graphql/v1?${q}`;
}

/** Busca los hashes actuales en el JS público del bloque (si la app cambió de versión). */
export function hashesDesdeJs(js = '') {
  const out = {};
  for (const op of Object.keys(HASHES)) {
    const m = new RegExp(`query ${op}\\b[\\s\\S]{0,400}?hash: \\\\?"([0-9a-f]{64})`).exec(js);
    if (m) out[op] = m[1];
  }
  return out;
}

async function redescubrirHashes(pausa) {
  const html = await pedir(WEB, 'text/html');
  const ver = /valtech\.carrefourar-bank-promotions@([\d.]+)/.exec(html)?.[1];
  if (!ver) throw new Error('Carrefour: no encontré la app de promos bancarias en la página');
  await pausa();
  const js = await pedir(`https://carrefourar.vtexassets.com/_v/public/assets/v1/published/bundle/public/react/asset.min.js?v=1&files=valtech.carrefourar-bank-promotions@${ver},common,BanksPromotions&workspace=master`, '*/*');
  return hashesDesdeJs(js);
}

async function consultar(operacion, hash) {
  const j = JSON.parse(await pedir(urlConsulta(operacion, hash), 'application/json'));
  if (j.errors?.length && !j.data) throw Object.assign(new Error(`Carrefour ${operacion}: ${j.errors[0]?.message}`), { persisted: true });
  return j.data;
}

/**
 * @param {{maxPaginas?: number, anteriores?: Map<string, any>, log?: Function, hoy?: string}} op
 * Tres consultas fijas: `maxPaginas` y `anteriores` no se usan.
 */
export async function leer({ maxPaginas = Infinity, anteriores = new Map(), log = () => {}, hoy = hoyAR() } = {}) {
  void maxPaginas; void anteriores;
  const pausa = () => esperar(info.pausaMs);
  let hashes = { ...HASHES };
  let datos;
  try {
    datos = await consultar('GetPromotions', hashes.GetPromotions);
  } catch (e) {
    log(`  carrefour: ${e.message}; busco los hashes de nuevo`);
    await pausa();
    hashes = { ...hashes, ...(await redescubrirHashes(pausa)) };
    await pausa();
    datos = await consultar('GetPromotions', hashes.GetPromotions);
  }
  const promociones = datos?.bankPromotions;
  if (!Array.isArray(promociones)) throw new Error('Carrefour: GetPromotions no trajo bankPromotions');
  await pausa();
  const bancos = (await consultar('GetBanks', hashes.GetBanks).catch(() => null))?.documents ?? [];
  await pausa();
  const tarjetas = (await consultar('GetCards', hashes.GetCards).catch(() => null))?.documents ?? [];
  return desdeRespuestas({ promociones, bancos, tarjetas }, { hoy, log });
}
