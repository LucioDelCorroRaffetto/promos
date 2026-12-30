// "Mi semana": para cada compra habitual, qué día de los próximos 7 conviene, dónde y con qué banco.
// Corre igual en el servidor y en el navegador; también elige qué promos hacen falta en la portada.
import { estado, presentar, soloBancos } from './consulta.js';
import { comoLoTengo } from './tarjetas.js';
import { compacto, diaSemana, hoyAR, normalizar } from './texto.js';
import { RESTRICTIVOS } from './requisitos.js';

/** `monto`: compra de referencia hasta que la persona ponga la suya. `cierra`: en los feriados grandes suele no abrir. */
export const COMPRAS = [
  { id: 'supermercados', nombre: 'Súper', monto: 80_000, cierra: true },
  { id: 'combustible', nombre: 'Nafta', monto: 50_000, cierra: false },
  { id: 'farmacia', nombre: 'Farmacia', monto: 30_000, cierra: true },
  { id: 'gastronomia', nombre: 'Comida', monto: 40_000, cierra: true },
];
const DIA = 86_400_000;
const sumar = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10);
export const proximosDias = (hoy, n = 7) => Array.from({ length: n }, (_, i) => sumar(hoy, i));

// ---------- Feriados nacionales (sin los días puente, que salen por decreto) ----------
const FIJOS = { '01-01': 'Año Nuevo', '03-24': 'Día de la Memoria', '04-02': 'Malvinas', '05-01': 'Día del Trabajador', '05-25': '25 de Mayo', '06-20': 'Día de la Bandera', '07-09': '9 de Julio', '12-08': 'Inmaculada Concepción', '12-25': 'Navidad' };
const TRASLADABLES = { '06-17': 'Güemes', '08-17': 'San Martín', '10-12': 'Diversidad Cultural', '11-20': 'Soberanía Nacional' };
const CIERRAN = new Set(['01-01', '05-01', '12-25']);

function pascua(a) {
  const c = Math.floor(a / 100); const g = a % 19; const k = Math.floor((c - 17) / 25);
  let i = (c - Math.floor(c / 4) - Math.floor((c - k) / 3) + 19 * g + 15) % 30;
  i -= Math.floor(i / 28) * (1 - Math.floor(i / 28) * Math.floor(29 / (i + 1)) * Math.floor((21 - g) / 11));
  const j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7;
  const l = i - j; const mes = 3 + Math.floor((l + 40) / 44);
  return `${a}-0${mes}-${String(l + 28 - 31 * Math.floor(mes / 4)).padStart(2, '0')}`;
}
/** Nombre del feriado que cae en esa fecha, o null. Los trasladables: martes y miércoles van al lunes anterior; jueves y viernes, al siguiente. */
export function feriado(fecha) {
  const anio = Number(fecha.slice(0, 4));
  if (FIJOS[fecha.slice(5)]) return FIJOS[fecha.slice(5)];
  const p = pascua(anio);
  if (fecha === sumar(p, -48) || fecha === sumar(p, -47)) return 'Carnaval';
  if (fecha === sumar(p, -2)) return 'Viernes Santo';
  for (const [md, nombre] of Object.entries(TRASLADABLES)) {
    const f = `${anio}-${md}`; const d = diaSemana(f);
    if (fecha === sumar(f, { 2: -1, 3: -2, 4: 4, 5: 3 }[d] ?? 0)) return nombre;
  }
  return null;
}

// ---------- Qué promos cuentan para cada compra ----------
// El rubro es más ancho que la compra: "farmacia" trae perfumerías y ópticas; "combustible", lubricantes; "gastronomía", bodegas.
const SIRVE = {
  farmacia: (n) => /farma/.test(n),
  gastronomia: (n) => !/^bodegas?\b|vinoteca|vineria/.test(n),
  combustible: (n) => !/lubric|\bfull\b|tienda|lavado/.test(n),
};
// Descuentos sobre un solo producto o una suscripción: no son la compra.
const PARCIAL = /suscripci|\bpro\b|descuento en (?!(?:el |tu )?(?:total|toda|compra|carrito)|nuestr|todo|el local|la app|tienda)/i;
const esDeLaCompra = (p) => p.descuentoPct > 0 && !PARCIAL.test(p.titulo ?? '') && (SIRVE[p.rubro]?.(normalizar(p.comercio)) ?? true);

const GENERICO = /adherid|que acept|^(?:(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo) )?(?:tod[ao]s l[ao]s )?(?:combustibles?|farmacias?|supermercados?|gastronomia|restaurantes?|confiterias?|heladerias?|estaciones de servicio)(?: bna)?$/;
/** Dónde es, para no repetir: las sucursales y variantes de una marca son el mismo lugar. */
const lugar = (p) => p.marca ?? (GENERICO.test(normalizar(p.comercio)) ? '*' : compacto(p.comercio));

// Marcas conocidas que solo están en una parte del país: ganan si la diferencia es buena.
const REGIONALES = new Set(['Cooperativa Obrera', 'La Anónima']);

const POR_PROGRAMA = { anses: 'Solo si cobrás de ANSES', tarjetaba: 'Solo con Tarjeta BA o Ciudadanía Porteña' };
/** Lo que pide la promo y no sabemos si la persona cumple; '' si no pide nada especial. */
function condicion(p, mios, { tengo, exclusiva }) {
  const r = exclusiva ? null : p.requisitos?.find((x) => RESTRICTIVOS.has(x.tipo) && !(x.tipo === 'jubilados' && mios.has('anses')));
  if (r) return r.texto;
  if (POR_PROGRAMA[p.entidad] && !mios.has(p.entidad)) return POR_PROGRAMA[p.entidad];
  if (mios.size && tengo === null) return `Vale ${soloBancos(p)}`; // marcó solo MODO: falta saber con qué banco
  if (p.descuentoPct > 60) return 'Un descuento tan alto suele ser para algunos clientes: confirmalo en la app';
  return '';
}

const minimoDe = (p) => Number(p.requisitos?.find((r) => r.tipo === 'minimo')?.texto.replace(/\D/g, '') ?? 0);
/**
 * Cuánto deja la promo en una compra de ese monto. `valor` es para ordenar: si el banco no informa el tope
 * el ahorro puede ser menor, y un comercio que casi nadie conoce no puede ganar por poca diferencia.
 */
function rendir(p, monto) {
  const bruto = monto * p.descuentoPct / 100;
  const tope = p.tope?.monto > 0 ? 'tiene' : p.sinTope ? 'sin' : 'noInforma';
  const ahorro = Math.round(tope === 'tiene' ? Math.min(bruto, p.tope.monto) : bruto);
  return { ahorro, tope, valor: ahorro * (tope === 'noInforma' ? 0.75 : 1) * (REGIONALES.has(p.marca) ? 0.75 : p.marca || lugar(p) === '*' ? 1 : 0.5) };
}

/** Todas las opciones para una compra, de mejor a peor, cada promo en su mejor día. */
function opciones(promos, { compra, monto, fechas, mios, tarjetas = null, preferidos }) {
  const out = [];
  for (const p of promos) {
    if (p.rubro !== compra.id || !esDeLaCompra(p) || minimoDe(p) > monto) continue;
    const dias = fechas.filter((f) => estado(p, f).hoy);
    if (!dias.length) continue;
    const cerrado = (f) => compra.cierra && CIERRAN.has(f.slice(5));
    const [fecha] = [...dias].sort((a, b) => cerrado(a) - cerrado(b) || preferidos.has(diaSemana(b)) - preferidos.has(diaSemana(a)) || a.localeCompare(b));
    const r = rendir(p, monto); const mio = comoLoTengo(p, mios, tarjetas); const { tengo } = mio;
    out.push({ p, fecha, dias, tengo, falta: mio.falta, aclara: mio.aclara, ...r, valor: r.valor * (cerrado(fecha) ? 0.5 : 1), cerrado: cerrado(fecha), condicion: condicion(p, mios, mio) });
  }
  // Empates: el día que sale a comprar, lo más cercano, la marca más conocida y, al final, el código (siempre igual).
  return out.sort((a, b) => b.valor - a.valor || preferidos.has(diaSemana(b.fecha)) - preferidos.has(diaSemana(a.fecha)) ||
    a.fecha.localeCompare(b.fecha) || (b.p.pts ?? 0) - (a.p.pts ?? 0) || a.p.id.localeCompare(b.p.id));
}
// La misma promo publicada para "Shell" y para "Combustibles" comparte el tope: no son dos opciones.
const misma = (a, b) => a.p.entidad === b.p.entidad && a.p.descuentoPct === b.p.descuentoPct && a.p.tope?.monto === b.p.tope?.monto && [lugar(a.p), lugar(b.p)].includes('*');
const distinta = (a) => (b) => a.p.id !== b.p.id && (a.fecha !== b.fecha || (lugar(a.p) !== lugar(b.p) && !misma(a, b)));

/**
 * @param {any[]} promos las de la portada (con `marca`, `pts` y `sinTope`)
 * @param {{hoy?: string, bancos?: string[], tarjetas?: object|null, montos?: Record<string, number>, preferidos?: number[]}} op `preferidos`: días en que sale a comprar
 */
export function semana(promos, { hoy = hoyAR(), bancos = [], tarjetas = null, montos = {}, preferidos = [] } = {}) {
  const mios = new Set(bancos); const fechas = proximosDias(hoy);
  const mostrar = (o) => (o ? { promo: presentar({ p: o.p, est: estado(o.p, hoy), tengo: o.tengo, falta: o.falta, aclara: o.aclara }), fecha: o.fecha, otrosDias: o.dias.filter((f) => f !== o.fecha), ahorro: o.ahorro, tope: o.tope, condicion: o.condicion, cerrado: o.cerrado } : null);
  const compras = COMPRAS.map((compra) => {
    const monto = montos[compra.id] > 0 ? montos[compra.id] : compra.monto;
    const todas = opciones(promos, { compra, monto, fechas, mios, tarjetas, preferidos: new Set(preferidos) });
    const mias = todas.filter((o) => o.tengo !== false);
    const seguras = mias.filter((o) => !o.condicion); const dudosas = mias.filter((o) => o.condicion);
    const mejor = seguras[0];
    const segunda = mejor ? seguras.find(distinta(mejor)) ?? dudosas.find(distinta(mejor)) : dudosas[0];
    // Con sus bancos no hay nada: qué se está perdiendo.
    const ajena = mejor || segunda ? null : todas.find((o) => o.tengo === false && !o.condicion);
    return { id: compra.id, nombre: compra.nombre, monto, mejor: mostrar(mejor), segunda: mostrar(segunda), ajena: mostrar(ajena) };
  });
  return {
    hoy, conBancos: mios.size > 0, compras,
    dias: fechas.map((fecha) => ({ fecha, dia: diaSemana(fecha), feriado: feriado(fecha), compras: compras.filter((c) => c.mejor?.fecha === fecha).map((c) => c.id) })),
  };
}

/**
 * Las que "Mi semana" necesita en la portada: las dos mejores de cada banco para varios montos de compra.
 * Se repite empezando en los días siguientes, por si alguien abre la web con datos de ayer.
 */
export function candidatasSemana(promos, hoy = hoyAR()) {
  const elegidas = new Set();
  const grupos = new Map();
  for (const p of promos) {
    if (!COMPRAS.some((c) => c.id === p.rubro) || !esDeLaCompra(p)) continue;
    for (const b of p.entidad === 'modo' && p.meta?.bancos?.length ? p.meta.bancos : [p.entidad]) {
      const k = `${p.rubro}|${b}`; (grupos.get(k) ?? grupos.set(k, []).get(k)).push(p);
    }
  }
  for (const [k, lista] of grupos) {
    const compra = COMPRAS.find((c) => k.startsWith(`${c.id}|`));
    // Además, lo mejor sin tarjeta de crédito: quien cargó que tiene solo débito también necesita opciones.
    const conDebito = lista.filter((p) => !p.tarjeta || p.tarjeta.tipos.includes('debito'));
    for (const [de, factores] of [[lista, [0.25, 0.5, 1, 2, 4, 10]], [conDebito.length < lista.length ? conDebito : [], [1]]]) for (const desde of [0, 1, 3]) for (const factor of factores) {
      const o = opciones(de, { compra, monto: compra.monto * factor, fechas: proximosDias(sumar(hoy, desde)), mios: new Set(), preferidos: new Set() });
      const seguras = o.filter((x) => !x.condicion); const segunda = seguras[0] && seguras.find(distinta(seguras[0]));
      for (const x of [seguras[0], segunda, segunda ? null : o.find((y) => y.condicion)]) if (x) elegidas.add(x.p.id);
    }
  }
  return elegidas;
}
