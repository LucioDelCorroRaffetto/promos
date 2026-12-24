// Fuente: bancos que publican sus promos en la plataforma de MODO / Play Digital (la misma que usa
// Macro, ver macro.js). La API pública "rewards-handler" lista las promos vigentes que puede usar
// el cliente de un banco, filtrando por su id (lista pública en rewards-handler.../banks).
// Sin login, cookies ni tokens; el host no tiene robots.txt (404). Un pedido por banco.
//
// Cada banco es una FUENTE aparte (id = entidad), porque sincronizar trabaja por fuente:
//   import { LECTORES as PLAYDIGITAL } from './playdigital.js';
//   export const FUENTES = { ..., ...PLAYDIGITAL };
// Cada lector tiene la interfaz de siempre: { info, convertir, leer }.
//
// Ojo: además de las promos propias del banco, el listado trae las promos generales de MODO
// ("Bancos adheridos": ChangoMás, DIA, Coto...) que ese banco acepta. Se guardan igual (son
// promos que el cliente de ese banco tiene), marcadas con meta.general = true para poder
// agruparlas o esconderlas en la vista. Solo se ven las promos que se pagan con MODO: las de
// tarjeta "clásicas" de cada banco que no pasan por MODO no aparecen acá.
import { getJSON } from './http.js';
import { leerPorcentaje, leerCuotas, montoONull } from './comun.js';
import { leerDias, fechaAR } from './macro.js';
import { inferirRubro } from '../modelo.js';

const BASE = 'https://rewards-handler.playdigital.com.ar/slots';
const WEB = 'https://www.modo.com.ar/promos';
const TAM = 5000; // sin paginar: la paginación de la API no tiene orden estable (ver macro.js)

/** Bancos con promos en la plataforma (dic-2026). uuid de rewards-handler.playdigital.com.ar/banks. */
export const BANCOS = [
  { id: 'icbc', nombre: 'ICBC', tipo: 'banco', banco: 'bcfcac03-6f79-4995-bfab-7b8916b0747a' },
  { id: 'credicoop', nombre: 'Credicoop', tipo: 'banco', banco: 'b59fbc01-420f-4d88-8d53-be17029bc4ba' },
  { id: 'hipotecario', nombre: 'Banco Hipotecario', tipo: 'banco', banco: 'b164059a-b71a-11ea-b3de-0242ac130004' },
  { id: 'santafe', nombre: 'Banco Santa Fe', tipo: 'banco', banco: 'd58d01e9-9411-4f6f-980f-fd469bcef30d' },
  { id: 'entrerios', nombre: 'Banco Entre Ríos', tipo: 'banco', banco: '521bea00-ec3a-49ab-a019-6ae0bddf57c3' },
  { id: 'sanjuan', nombre: 'Banco San Juan', tipo: 'banco', banco: '74f9a732-f38f-4e2e-8263-b51e114ce1f3' },
  { id: 'santacruz', nombre: 'Banco Santa Cruz', tipo: 'banco', banco: '888318e4-0537-457c-9db2-767dbc2f6bd3' },
  { id: 'bancor', nombre: 'Bancor', tipo: 'banco', banco: '96d00eb6-7d82-4d41-ae31-4e76da979cf9' },
  { id: 'corrientes', nombre: 'Banco de Corrientes', tipo: 'banco', banco: '4ae6a213-2991-4c7a-820f-5be7646cd513' },
  { id: 'columbia', nombre: 'Banco Columbia', tipo: 'banco', banco: 'ad400e13-f76a-4877-a01d-1819d16146e9' },
  { id: 'bpn', nombre: 'BPN (Neuquén)', tipo: 'banco', banco: '0d5e249d-a5c7-4210-9f88-9bb04ce1453e' },
  { id: 'chubut', nombre: 'Banco del Chubut', tipo: 'banco', banco: '5d41169c-5ffc-44cd-9217-c716a6d93e12' },
  { id: 'bse', nombre: 'Banco Santiago del Estero', tipo: 'banco', banco: '55d67acc-9729-491f-9fdb-867477a79738' },
  { id: 'bica', nombre: 'Banco Bica', tipo: 'banco', banco: '6f3ec9ee-e522-4173-bc42-2066873071d2' },
  { id: 'piano', nombre: 'Banco Piano', tipo: 'banco', banco: '29e77dfe-9687-4ad3-94e4-49262eeadda7' },
  { id: 'dino', nombre: 'Banco Dino', tipo: 'banco', banco: 'de724a57-e527-43aa-b672-481b9ee5b053' },
  { id: 'yoy', nombre: 'YOY (ICBC)', tipo: 'billetera', banco: 'f3f5910c-013f-47f7-819e-3d802cf3f7b7' },
  { id: 'buepp', nombre: 'Buepp (Ciudad)', tipo: 'billetera', banco: '661d0b0f-556f-4e7b-9c79-823e1cd901a1' },
  { id: 'montemar', nombre: 'Montemar', tipo: 'financiera', banco: 'fc68ab32-372d-478a-8cc0-911cd9e4075e' },
];

/** Rubros de MODO (map-handler.playdigital.com.ar/categories) -> texto que entiende inferirRubro. */
const RUBRO_POR_CATEGORIA = {
  1: 'supermercado', 2: 'gastronomia', 3: 'indumentaria', 4: 'farmacia', 5: 'combustible',
  6: 'deporte', 7: 'hogar', 8: 'vehiculo', 10: 'electro', 11: 'ferreteria', 12: 'mascota',
  13: 'libreria', 14: 'turismo', 15: '',
};

const ORDEN_MEDIOS = ['qr-modo', 'nfc', 'online', 'credito', 'debito', 'visa', 'mastercard', 'amex', 'cabal'];
const MARCAS = { visa: 'visa', master: 'mastercard', maestro: 'mastercard', american_express: 'amex', cabal: 'cabal' };

export function medios(x) {
  const m = new Set();
  const flujo = String(x.payment_flow ?? '').split(',').map((s) => s.trim());
  if (flujo.includes('instore')) m.add('qr-modo');
  if (flujo.some((f) => f.includes('nfc'))) m.add('nfc');
  if (flujo.includes('online')) m.add('online');
  if (x.credit_list?.length) m.add('credito');
  if (x.debit_list?.length) m.add('debito');
  for (const t of [...(x.credit_list ?? []), ...(x.debit_list ?? [])]) if (MARCAS[t]) m.add(MARCAS[t]);
  return [...m].sort((a, b) => ORDEN_MEDIOS.indexOf(a) - ORDEN_MEDIOS.indexOf(b));
}

const fila = (x, i) => String(x.content?.row?.[i]?.text ?? '').replace(/\s+/g, ' ').trim();
const GENERICO = /^(comercios? adheridos?|consult[aá].*|\.?)$/i;
const SEG_GENERAL = /^(bancos adheridos|modo|\.|\d*)$/i;

function comercioDe(x) {
  const r0 = fila(x, 0);
  if (r0 && !GENERICO.test(r0)) return r0;
  return String(x.title ?? '')
    .replace(/^\s*\d{1,3}\s*%\s*(de \w+\s*)?en\s+/i, '')
    .replace(/\s+con\s+modo\b.*$/i, '')
    .trim();
}

/** "Desde el 01/12 al 31/03": texto informativo de la fila 2 (las fechas reales vienen aparte). */
const vigenciaTexto = (x) => (/^(desde|el)\b/i.test(fila(x, 2)) ? fila(x, 2) : '');

/** Promos que no son para el público (beneficios corporativos de una empresa). */
export const esPrivada = (x) => /beneficio corporativo/i.test(`${fila(x, 1)} ${x.title ?? ''}`);

/** Convierte una tarjeta de rewards-handler en Promo para el banco `b` (de BANCOS). */
export function convertirPara(b, x) {
  const texto = fila(x, 1) || String(x.title ?? '').trim();
  const comercio = comercioDe(x);
  const cat = x.categories_whitelist?.categories?.[0]?.map_category;
  const tope = montoONull(fila(x, 4));
  const seg = fila(x, 5);
  const general = SEG_GENERAL.test(seg);
  const donde = String(x.where ?? '').replace(/\s+/g, ' ').trim();
  const vig = vigenciaTexto(x);
  return {
    id: `${b.id}:${x.promo_id}`,
    entidad: b.id,
    comercio,
    rubro: inferirRubro(RUBRO_POR_CATEGORIA[cat] ?? '', comercio, x.search_tags),
    titulo: texto,
    descuentoPct: leerPorcentaje(texto),
    cuotas: leerCuotas(texto) ?? leerCuotas(x.title ?? ''),
    tope: tope ? { monto: tope, frecuencia: null } : null,
    dias: leerDias(x.days_of_week),
    desde: fechaAR(x.start_date),
    hasta: fechaAR(x.stop_date),
    medios: medios(x),
    condiciones: [
      !general ? `Exclusivo ${seg}.` : '',
      `Pagando con MODO desde la app de ${b.nombre}.`,
      donde && donde !== comercio && !GENERICO.test(donde) ? `${donde}.` : '',
      vig ? `${vig}.` : '',
    ].filter(Boolean).join(' '),
    url: x.slug ? `${WEB}/${encodeURIComponent(x.slug)}` : WEB,
    fuente: b.id,
    meta: { general, plataforma: 'playdigital', promoId: x.promo_id, ...(x.content?.image?.primary_image ? { logo: x.content?.image?.primary_image } : {}) },
  };
}

/** Arma el lector { info, convertir, leer } de un banco. */
export function crearLector(b) {
  const info = { id: b.id, entidad: b.id, nombre: b.nombre, pausaMs: 1_000 };
  const convertir = (x) => convertirPara(b, x);
  /** Un solo pedido; maxPaginas y anteriores no se usan (el listado trae todo). */
  async function leer({ log = () => {} } = {}) {
    const url = `${BASE}?slots=web-banco-hub-promos_corriendo&source=web_bank&banks=${b.banco}&origin=web_bank&slot_info=false&fcalcstatus=running&limit=${TAM}&page=1`;
    const j = await getJSON(url, { timeoutMs: 120_000 });
    if (!Array.isArray(j?.data?.cards)) throw new Error(`${b.nombre}: rewards-handler respondió algo raro`);
    const total = j.metadata?.pagination?.total_results ?? j.data.cards.length;
    const paginas = j.metadata?.pagination?.total_pages ?? 1;
    const promos = new Map();
    for (const x of j.data.cards) {
      if (!x.promo_id || esPrivada(x)) continue;
      const p = convertir(x);
      promos.set(p.id, p);
    }
    const completa = paginas <= 1 && j.data.cards.length >= total;
    log(`  ${b.id}: ${promos.size} promos (${j.data.cards.length} tarjetas)${completa ? '' : ' — lectura parcial'}`);
    return { promos: [...promos.values()], completa };
  }
  return { info, convertir, leer };
}

/** { icbc: {info, convertir, leer}, credicoop: {...}, ... } */
export const LECTORES = Object.fromEntries(BANCOS.map((b) => [b.id, crearLector(b)]));
