// Historial de compras: qué promos usó la persona, cuánto ahorró y qué recomendarle.
// Vive solo en este dispositivo: no se sube a la cuenta ni se manda a ningún lado.
import { CADA, conComo, repartirTope, topeDe } from './topes.js';

const MAX = 500;
const DIA = 86_400_000;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const clave = (s) => String(s ?? '').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
const corto = (s, n = 80) => String(s ?? '').slice(0, n);
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);

/** "12.500", "$ 12500,50" o "12500.5" → 12500.5. null si no es un monto razonable. */
export function leerMontoGasto(texto) {
  let t = String(texto ?? '').replace(/[$\s]/g, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  t = /[.,]\d{1,2}$/.test(t) ? `${t.slice(0, t.search(/[.,]\d{1,2}$/)).replace(/[.,]/g, '')}.${/\d{1,2}$/.exec(t.slice(-2))[0]}` : t.replace(/[.,]/g, '');
  const n = Number(t);
  return n > 0 && n <= 1e9 ? Math.round(n * 100) / 100 : null;
}

/** Lo que devuelve la promo por ese gasto, sin pasar el tope. null si no se puede saber. */
export function ahorroDe(promo, monto) {
  if (!monto || !(promo.descuentoPct > 0)) return null;
  const bruto = monto * Math.min(promo.descuentoPct, 100) / 100;
  return Math.round(promo.tope?.monto > 0 ? Math.min(bruto, promo.tope.monto) : bruto);
}

/**
 * Naranja X le cambia el código a cada comercio casi todos los días: el nuestro se arma con el nombre
 * del comercio y el plan. Pasa los códigos viejos al nuevo; los demás quedan igual.
 */
export const codigoNaranja = (comercio, plan) => `naranjax:${encodeURIComponent(String(comercio).trim().toLowerCase().toWellFormed?.() ?? String(comercio).trim().toLowerCase())}-${plan}`;
export function idEstable({ id, comercio }) {
  const plan = /^naranjax:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}-([0-9a-f]{10})$/.exec(id ?? '')?.[1];
  return plan && comercio ? codigoNaranja(comercio, plan) : id;
}

/** Guarda también lo que decía la promo (%, tope, plazo): así el cálculo sigue andando cuando vence o la sacan. */
export function nuevaCompra(promo, { fecha, monto = null, como }) {
  const pct = promo.descuentoPct > 0 ? Math.min(promo.descuentoPct, 100) : null;
  return { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, fecha, promo: corto(promo.id, 300), comercio: corto(promo.comercio), rubro: corto(promo.rubro, 30),
    banco: corto(promo.entidadNombre, 40), beneficio: corto(promo.beneficio, 40), monto, ahorro: ahorroDe(promo, monto),
    pct, tope: pct ? topeDe(promo) : null, desde: promo.desde ?? null, hasta: promo.hasta ?? null, compartido: Boolean(promo.topeCompartido),
    ...conComo(pct ? como ?? (promo.cobro === 'reintegro' ? 'pendiente' : promo.cobro) : ''), plazo: promo.plazo ?? null, preguntar: null };
}

/** Las compras anotadas antes de que existiera el control de topes: el % sale del texto y el tope, del ahorro recortado. */
function completarVieja(c) {
  if ('pct' in c) return c;
  const pct = /^Gratis\b/.test(c.beneficio ?? '') ? 100 : Number(/^(\d{1,3})% off/.exec(c.beneficio ?? '')?.[1]) || null;
  const recortada = pct && c.monto > 0 && c.ahorro > 0 && c.ahorro < Math.round(c.monto * pct / 100);
  return { ...c, pct, tope: recortada ? { monto: c.ahorro, cada: 'nose' } : null };
}

/** Lo guardado puede estar roto o tocado: entra solo lo que tiene sentido, de lo más nuevo a lo más viejo. */
export function validarCompras(dato) {
  const num = (n) => (typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 1e9 ? n : null);
  const ahorro = (n) => (n === 0 ? 0 : num(n)); // 0: ya había usado todo el tope
  const dia = (f) => (typeof f === 'string' && FECHA.test(f) && !Number.isNaN(Date.parse(f)) ? f : null);
  const uno = (x, lista) => (lista.includes(x) ? x : null);
  return repartirTope((Array.isArray(dato) ? dato : [])
    .filter((c) => c && typeof c.id === 'string' && typeof c.comercio === 'string' && c.comercio && FECHA.test(c.fecha) && !Number.isNaN(Date.parse(c.fecha)))
    .map(completarVieja)
    .map((c) => ({ id: corto(c.id, 20), fecha: c.fecha, promo: corto(idEstable({ id: c.promo, comercio: c.comercio }), 300), comercio: corto(c.comercio), rubro: corto(c.rubro, 30), banco: corto(c.banco, 40), beneficio: corto(c.beneficio, 40), monto: num(c.monto), ahorro: ahorro(c.ahorro),
      pct: num(c.pct) && c.pct <= 100 ? c.pct : null, tope: num(c.tope?.monto) ? { monto: c.tope.monto, cada: uno(c.tope.cada, [...CADA, 'nose']) } : null,
      desde: dia(c.desde), hasta: dia(c.hasta), compartido: c.compartido === true,
      cobro: uno(c.cobro, ['reintegro', 'momento']), estado: c.cobro === 'reintegro' ? uno(c.estado, ['pendiente', 'si', 'no']) ?? 'pendiente' : null,
      plazo: Number.isInteger(c.plazo) && c.plazo > 0 && c.plazo <= 180 ? c.plazo : null, preguntar: dia(c.preguntar) }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, MAX));
}

export function resumen(compras, hoy) {
  const mes = compras.filter((c) => c.fecha.slice(0, 7) === hoy.slice(0, 7));
  const suma = (l) => l.reduce((t, c) => t + (c.estado === 'no' ? 0 : c.ahorro ?? 0), 0);
  return { compras: compras.length, delMes: mes.length, ahorroMes: suma(mes), ahorroTotal: suma(compras) };
}

/**
 * Promos parecidas a lo que compra: primero los mismos lugares, después los mismos rubros.
 * Lo reciente pesa más, y lo guardado con el corazón también suma, pero menos.
 * @param {any[]} candidatas promos que sirven ese día, de mejor a peor
 */
export function recomendar(candidatas, { compras = [], guardadas = [], hoy, tope = 12 }) {
  const lugares = new Map(); const rubros = new Map();
  const sumar = (x, peso) => {
    const l = clave(x.comercio);
    if (l) lugares.set(l, (lugares.get(l) ?? 0) + peso);
    if (x.rubro && x.rubro !== 'otros') rubros.set(x.rubro, (rubros.get(x.rubro) ?? 0) + peso);
  };
  for (const c of compras) sumar(c, 0.5 ** (Math.max(0, diasEntre(c.fecha, hoy)) / 45));
  for (const g of guardadas) if (g.comercio) sumar(g, 0.3);
  if (!lugares.size) return [];
  const vistos = new Set(); const porRubro = new Map(); const maxRubro = Math.max(4, Math.ceil(tope / Math.max(rubros.size, 1)));
  return candidatas
    .map((p, i) => ({ p, lugar: lugares.get(clave(p.comercio)) ?? 0, rubro: rubros.get(p.rubro) ?? 0, i }))
    .filter((x) => x.lugar || x.rubro)
    .map((x) => ({ ...x, pts: (x.lugar ? 5 + x.lugar : 0) + Math.min(x.rubro, 5) - x.i / Math.max(candidatas.length, 1) }))
    .sort((a, b) => b.pts - a.pts)
    .filter(({ p, lugar }) => {
      const c = clave(p.comercio); const n = porRubro.get(p.rubro) ?? 0;
      if (vistos.has(c) || (!lugar && n >= maxRubro)) return false;
      vistos.add(c); porRubro.set(p.rubro, n + 1); return true;
    })
    .slice(0, tope).map((x) => x.p);
}
