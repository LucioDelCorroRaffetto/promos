// Fuente: Banco Ciudad (bancociudad.com.ar/beneficios, la misma API pública "beneficios_rest" que
// usa su buscador). robots.txt permite todo (solo excluye URLs con ?utm).
// El listado (POST /busqueda, 100 por página, ~1200 promos ≈ 12 pedidos) trae %, cuotas, días,
// medios, rubro y un resumen con el tope. La vigencia (desde/hasta) solo está en el detalle
// (POST /beneficios/<id>): lo pedimos para promos nuevas o que cambiaron, con un máximo por
// corrida, y se vuelve a pedir cada 30 días (igual que galicia.js).
import { esperar } from './http.js';
import { inferirRubro } from '../modelo.js';

const BASE = 'https://www.bancociudad.com.ar/beneficios_rest/beneficios';
const WEB = 'https://www.bancociudad.com.ar/beneficios';
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';
const TAM = 100;

export const info = { id: 'ciudad', entidad: 'ciudad', nombre: 'Banco Ciudad', pausaMs: 1_000 };

export const DIAS_DETALLE = 30;
export function detalleReciente(fecha, hoy = new Date()) {
  return !!fecha && (hoy - new Date(`${fecha}T00:00:00Z`)) / 86_400_000 < DIAS_DETALLE;
}

/** La API del Ciudad solo acepta POST con cuerpo { data, header }. Mismo UA y reintentos que getJSON. */
export async function postJSON(url, data, { reintentos = 2, timeoutMs = 30000 } = {}) {
  let ultimoError;
  for (let intento = 0; intento <= reintentos; intento++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': UA, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, header: {} }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
      const j = await res.json();
      if (j?.mensaje !== 'OK') throw new Error(`Banco Ciudad respondió "${String(j?.retorno ?? j?.mensaje).slice(0, 120)}" en ${url}`);
      return j.retorno;
    } catch (e) {
      ultimoError = e;
      if (intento < reintentos) await esperar(2000 * (intento + 1));
    }
  }
  throw ultimoError;
}

export const busqueda = (pagina) => ({
  categoria_shoppings: false, palabra_clave: '', rubros: [0], dias: '', quotas: [], medios_de_pago: [0],
  limite_descuento: 0, latitud: null, longitud: null, zona: null, destacado: false, aplica_tienda: false,
  tipo_cliente: 'PERSONA', ordenamiento: 'popularidad', numero_pagina: pagina, tamano_pagina: TAM,
});

/** "LMMJVSD" con '-' en los días que no aplica -> [1..7]; todos -> [] */
export function leerDias(x) {
  if (x.todos_dias) return [];
  const s = String(x.dias ?? '');
  const dias = [...s.slice(0, 7)].map((c, i) => (c !== '-' && c !== ' ' ? i + 1 : 0)).filter(Boolean);
  return dias.length === 7 ? [] : dias;
}

/** "Tope: $10.000 por transacción", "tope de reintegro de $15.000 mensual por cliente" */
export function leerTope(texto = '') {
  const m = /tope[^$]{0,40}\$\s*([\d.]+(?:,\d+)?)([^.]{0,40})/i.exec(texto);
  if (!m) return null;
  const monto = Number(m[1].replace(/\./g, '').replace(',', '.'));
  if (!(monto > 0)) return null;
  const resto = `${m[0].slice(0, m[0].indexOf('$'))} ${m[2]}`.toLowerCase();
  const frecuencia = /mensual|por mes|al mes/.test(resto) ? 'Mensual'
    : /semanal|por semana/.test(resto) ? 'Semanal'
      : /diari|por d[ií]a/.test(resto) ? 'Diario'
        : /transacci|por compra|por operaci/.test(resto) ? 'Por compra'
          : null;
  return { monto, frecuencia };
}

export function leerMedios(x) {
  const m = new Set();
  for (const mp of x.medios_pago ?? []) {
    const n = String(mp.nombre ?? '').toUpperCase();
    if (n.includes('VISA')) m.add('visa');
    if (n.includes('MASTER')) m.add('mastercard');
    if (n.includes('MAESTRO')) { m.add('maestro'); m.add('debito'); }
    if (n.includes('DEBITO') || n.includes('DÉBITO')) m.add('debito');
    if (mp.credito === 'S') m.add('credito');
    if (n.includes('BUEPP')) m.add('buepp');
    if (n.includes('APP CIUDAD')) m.add('app-ciudad');
  }
  const t = `${x.resumen ?? ''} ${x.descuentoAdicionalDescripcion ?? ''}`.toLowerCase();
  if (/\bmodo\b|\bqr\b/.test(t)) m.add('qr-modo');
  if (/cr[eé]dito/.test(t)) m.add('credito');
  if (/d[eé]bito/.test(t)) m.add('debito');
  return [...m];
}

/** Rubros del banco que confunden a inferirRubro ("Cuidado personal" -> 'personal' = telefonía). */
const PISTAS = {
  'cuidado personal': '', 'comercios vecinos': '', otros: '', 'tienda ciudad': '', gaming: '', navidad: 'regalo',
  automotores: 'vehiculo', bicicleterias: 'bike', electro: 'electro', impuestos: 'servicio', perfumerias: 'perfumer',
  'comercios gastronomicos': 'gastronomia', 'moda y accesorios': 'moda',
};
export function pistaRubro(nombre = '') {
  const n = String(nombre).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return n in PISTAS ? PISTAS[n] : nombre;
}

function armarTitulo(x) {
  const partes = [];
  if (x.promoDosPorUno === 'S') partes.push('2x1');
  if (x.descuento > 0) partes.push(`${x.descuento}% de descuento`);
  if (x.cuotas > 0) partes.push(`${x.cuotas} cuotas sin interés`);
  let t = partes.join(' + ');
  if (x.descuentoAdicionalDescripcion) t += ` (adicional ${x.descuentoAdicionalDescripcion})`;
  return t || (x.resumen ?? '').slice(0, 80);
}

/**
 * Convierte un beneficio del listado (/busqueda) en Promo.
 * @param {object} x beneficio tal como viene de la API
 * @param {Map<number,string>|Record<number,string>} [rubros] id de rubro del banco -> nombre
 */
export function convertir(x, rubros = new Map()) {
  const nombreRubro = pistaRubro((rubros instanceof Map ? rubros.get(x.rubroId) : rubros[x.rubroId]) ?? '');
  const comercio = String(x.comercio_nombre ?? '').replace(/\.+$/, '').trim();
  const resumen = String(x.resumen ?? '').replace(/\s+/g, ' ').trim();
  const titulo = armarTitulo(x);
  return {
    id: `ciudad:${x.id}`,
    entidad: 'ciudad',
    comercio,
    rubro: inferirRubro(nombreRubro, comercio, resumen),
    titulo,
    descuentoPct: x.descuento > 0 ? x.descuento : null,
    cuotas: x.cuotas > 0 ? x.cuotas : null,
    tope: x.sin_tope ? null : leerTope(resumen),
    dias: leerDias(x),
    desde: null,
    hasta: null,
    medios: leerMedios(x),
    condiciones: [resumen, x.aplica_tienda_online ? 'Aplica en tienda online.' : ''].filter(Boolean).join(' '),
    url: `${WEB}/detalle/${x.id}`,
    fuente: 'ciudad',
    meta: { listaHuella: [titulo, resumen, x.dias, x.rubroId].join('|'), detalle: false },
  };
}

/** Direcciones donde vale, si el banco las publica: [dirección, localidad, provincia, lat, lon]. */
export function leerLocales(d) {
  return (d?.sucursales_cercanas ?? []).filter((s) => s?.direccion).slice(0, 300).map((s) => {
    const ok = Number(s.latitud) && Number(s.longitud);
    return [String(s.direccion).replace(/, Argentina\.?$/, '').replace(/\s+/g, ' ').trim(), '', '', ok ? Number(s.latitud) : null, ok ? Number(s.longitud) : null];
  });
}

/** Completa con el detalle (POST /beneficios/<id>): vigencia y nombre de rubro. */
export function aplicarDetalle(p, d) {
  const b = d?.beneficio ?? {};
  const fecha = (s) => (s ? String(s).slice(0, 10) : null); // "2026-11-01T03:00:00.000+00:00" = 00:00 AR
  return {
    ...p,
    rubro: b.nombreRubro && pistaRubro(b.nombreRubro) ? inferirRubro(pistaRubro(b.nombreRubro), p.comercio, p.condiciones) : p.rubro,
    desde: fecha(b.fechaDesde) ?? p.desde,
    hasta: fecha(b.fechaHasta) ?? p.hasta,
    meta: { ...p.meta, locales: leerLocales(d), detalle: true, detalleEl: new Date().toISOString().slice(0, 10) },
  };
}

/**
 * @param {{anteriores?: Map<string, any>, maxDetalles?: number, maxPaginas?: number, log?: Function}} op
 */
export async function leer({ anteriores = new Map(), maxDetalles = 300, maxPaginas = Infinity, log = () => {} } = {}) {
  const listado = new Map();
  const rubros = new Map();
  let total = Infinity;
  let paginas = 0;
  for (let pagina = 1; (pagina - 1) * TAM < total && pagina <= maxPaginas; pagina++) {
    if (pagina > 1) await esperar(info.pausaMs);
    const r = await postJSON(`${BASE}/busqueda`, busqueda(pagina));
    if (!Array.isArray(r?.beneficios)) throw new Error(`Banco Ciudad respondió algo raro en la página ${pagina}`);
    total = r.cantidadTotalBeneficios ?? 0;
    for (const g of r.rubrosPorCliente ?? []) for (const ru of g.rubros ?? []) rubros.set(ru.id, ru.nombre);
    for (const x of r.beneficios) listado.set(x.id, x);
    paginas = pagina;
    log(`  ciudad: listado ${listado.size}/${total}`);
    if (!r.beneficios.length) break;
  }

  const items = [...listado.values()].map((x) => {
    const p = convertir(x, rubros);
    const vieja = anteriores.get(p.id);
    const mismoListado = vieja?.meta?.detalle && vieja.meta.listaHuella === p.meta.listaHuella;
    const fechaDetalle = vieja?.meta?.detalleEl ?? vieja?.creadaEl?.slice(0, 10);
    const reusable = mismoListado ? (({ verificadaEl, creadaEl, huella, ...resto }) => resto)(vieja) : null;
    const pedir = !mismoListado || !detalleReciente(fechaDetalle) || !vieja.meta.locales; // las leídas antes de guardar locales se repasan
    return { x, p, reusable, pedir, prioridad: mismoListado ? 1 : 0 };
  });

  const cola = items.filter((i) => i.pedir).sort((a, b) => a.prioridad - b.prioridad).slice(0, maxDetalles);
  let pedidos = 0;
  for (const item of cola) {
    try {
      await esperar(info.pausaMs);
      const d = await postJSON(`${BASE}/${item.x.id}`, { latitud: null, longitud: null });
      if (d?.beneficio) item.detallada = aplicarDetalle(item.p, d);
      pedidos++;
      if (pedidos % 50 === 0) log(`  ciudad: ${pedidos}/${cola.length} detalles pedidos`);
    } catch (e) {
      log(`  ciudad: no pude leer el detalle de ${item.x.id}: ${e.message}`);
    }
  }
  const promos = items.map((i) => i.detallada ?? i.reusable ?? i.p);
  const pendientes = items.filter((i) => i.pedir).length - pedidos;
  if (pendientes > 0) log(`  ciudad: quedan ${pendientes} detalles (vigencia) por pedir; siguen en las próximas corridas`);
  return { promos, completa: paginas > 0 && listado.size >= total };
}
