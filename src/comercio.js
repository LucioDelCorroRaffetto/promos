// Página de un comercio: junta todas sus promos vigentes, estén escritas como estén, y las ordena para mostrar.
// En el sitio publicado es js/comercio.js (lo copia scripts/construir-web.js) y corre en el Web Worker.
import { comerciosDe, claveComercio } from '../public/nombres.js';
import { claveVisible, estado, presentar, puntaje } from './consulta.js';
import { comoLoTengo } from './tarjetas.js';
import { RESTRICTIVOS } from './requisitos.js';
import { ENTIDADES } from './modelo.js';
import { compacto, diaSemana, hoyAR, ultimoDia } from './texto.js';

const NOMBRES = new Map(ENTIDADES.map((e) => [e.id, e.nombre]));
const masDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const vencida = (p, fecha) => Boolean(p.hasta) && (p.hasta < fecha || ultimoDia(p) < fecha);

/** Dónde vale: 'online', 'local', 'ambos' o null si el banco no lo dice. (`canal` no: así se reconocen las ofertas de Telegram.) */
export function dondeVale(p) {
  const pide = new Set(p.requisitos?.map((r) => r.tipo));
  if (pide.has('online') !== pide.has('local')) return pide.has('online') ? 'online' : 'local';
  // Carrefour lista los formatos donde vale.
  const formatos = /V[aá]lido en: ([^\n]+)/.exec(p.fuente === 'carrefour' || /^carrefour:/.test(p.id ?? '') ? p.condiciones ?? '' : '')?.[1];
  const online = p.medios?.includes('online') || /carrefour\.com/i.test(formatos ?? '');
  const local = p.medios?.includes('presencial') || p.medios?.includes('tarjeta-fisica') || /hiper|market|express|maxi/i.test(formatos ?? '');
  if (online || local) return online && local ? 'ambos' : online ? 'online' : 'local';
  return /\.\s?com\b|\b(?:online|digital|web)\b/i.test(p.comercio ?? '') ? 'online' : null;
}

/** De qué banco es para agruparla: una de MODO que pide un solo banco va con ese banco. */
export function grupoDe(p, mios = new Set()) {
  if (p.entidad !== 'modo') return p.entidad;
  const bancos = (p.meta?.bancos ?? []).filter((b) => NOMBRES.has(b));
  return bancos.find((b) => mios.has(b)) ?? (bancos.length === 1 ? bancos[0] : 'modo');
}

const ACLARAR = /\s-\s|\b(?:jubilados|express|market|hiper|maxi|electro|boxes|nfc|full)\b/i;
const comun = (x) => x.exclusiva || !x.requisitos?.some((r) => RESTRICTIVOS.has(r.tipo));
const mejorQue = (a, b) => (b.descuentoPct ?? 0) - (a.descuentoPct ?? 0) || (b.cuotas ?? 0) - (a.cuotas ?? 0) ||
  Number(comun(b)) - Number(comun(a)) || (b.tope?.monto ?? 0) - (a.tope?.monto ?? 0);

/** Por banco: primero los tuyos, después los que no se sabe y al final los que no tenés; adentro, de mayor a menor. */
function porBanco(lista) {
  const grupos = new Map();
  for (const x of lista) (grupos.get(x.grupo) ?? grupos.set(x.grupo, []).get(x.grupo)).push(x);
  const orden = (g) => (g.promos.some((x) => x.loTengo === true) ? 0 : g.promos.some((x) => x.loTengo === null) ? 1 : 2);
  return [...grupos].map(([id, l]) => ({ id, nombre: NOMBRES.get(id) ?? id, promos: l.sort((a, b) => Number(b.loTengo === true) - Number(a.loTengo === true) || mejorQue(a, b)) }))
    .map((g) => ({ ...g, orden: orden(g) }))
    .sort((a, b) => a.orden - b.orden || mejorQue(a.promos[0], b.promos[0]) || b.promos.length - a.promos.length || a.nombre.localeCompare(b.nombre))
    .map(({ orden: o, ...g }) => ({ ...g, tuyo: o === 0, ajeno: o === 2 }));
}

/** El mejor descuento que podés usar. Los que piden algo especial (jubilados, clientes nuevos) solo si no hay otro. */
function elegirMejor(lista) {
  const sirven = lista.filter((x) => x.loTengo !== false);
  const l = [...(sirven.length ? sirven : lista)].sort((a, b) => Number(comun(b)) - Number(comun(a)) || mejorQue(a, b));
  const mejor = l[0];
  if (!mejor) return null;
  return { id: mejor.id, tuyo: mejor.loTengo === true, ajeno: mejor.loTengo === false, hayCondicionado: comun(mejor) && l.some((x) => !comun(x) && (x.descuentoPct ?? 0) > (mejor.descuentoPct ?? 0)) };
}

/** El nombre más usado; a igual uso, el que no está todo en mayúsculas. */
function nombreDe(promos, clave) {
  const usos = new Map();
  for (const p of promos) {
    const l = comerciosDe(p.comercio); const x = l.find((c) => c.clave === clave);
    if (x.nombre) return x.nombre;
    usos.set(p.comercio, (usos.get(p.comercio) ?? 0) + 1);
  }
  const gritado = (s) => Number(s === s.toUpperCase());
  return [...usos].sort((a, b) => b[1] - a[1] || gritado(a[0]) - gritado(b[0]))[0][0];
}
const masComun = (l) => { const n = new Map(); for (const x of l) n.set(x, (n.get(x) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; };
const rubroDe = (l) => masComun(l.map((p) => p.rubro).filter((r) => r && r !== 'otros')) ?? 'otros';
const logoDe = (l) => l.find((p) => p.logo && comerciosDe(p.comercio).length === 1)?.logo ?? null;

/**
 * Todo lo que muestra la página. `promos` trae cada promo una sola vez; las secciones llevan solo los ids.
 * @param {any[]} todas
 * @param {{comercio: string, fecha?: string, bancos?: string[], tarjetas?: object|null}} op  comercio: un nombre o la clave de la dirección
 * @returns {null | object} null si no hay promos vigentes de ese comercio
 */
export function paginaComercio(todas, { comercio, fecha = hoyAR(), bancos = [], tarjetas = null }) {
  const clave = claveComercio(comercio);
  if (!clave) return null;
  const mios = new Set(bancos);
  const vistas = new Set();
  const propias = todas.filter((p) => {
    if (vencida(p, fecha) || !comerciosDe(p.comercio).some((c) => c.clave === clave)) return false;
    const k = claveVisible(p);
    return !vistas.has(k) && vistas.add(k);
  });
  if (!propias.length) return null;
  const nombre = nombreDe(propias, clave);
  const marca = comerciosDe(nombre)[0]?.nombre;
  const lista = propias.map((p) => {
    const donde = dondeVale(p);
    // "Farmacity - Riestra", "Disco Jubilados", "Jumbo Express": se aclara, porque puede valer solo ahí.
    const sucursal = marca && (comerciosDe(p.comercio)[1] || ACLARAR.test(p.comercio)) ? p.comercio : null;
    const mio = comoLoTengo(p, mios, tarjetas);
    return { ...presentar({ p, est: estado(p, fecha), ...mio }), ...(mio.exclusiva ? { exclusiva: true } : {}), grupo: grupoDe(p, mios), ...(donde ? { dondeVale: donde } : {}), ...(sucursal ? { sucursal } : {}) };
  });
  // Solo cuotas: sección aparte. Un descuento que además da cuotas queda con los descuentos.
  const soloCuotas = (x) => Boolean(x.cuotas) && !x.descuentoPct;
  const descuentos = lista.filter((x) => !soloCuotas(x));
  const conId = (grupos) => grupos.map((g) => ({ ...g, promos: g.promos.map((x) => x.id) }));
  const vale = (x, f) => estado(x, f).hoy;
  const fechas = Array.from({ length: 7 }, (_, i) => masDias(fecha, i));
  const siempre = new Set(descuentos.filter((x) => fechas.every((f) => vale(x, f))).map((x) => x.id));
  const semana = fechas.slice(1).map((f) => {
    const deEse = descuentos.filter((x) => vale(x, f));
    return { fecha: f, dia: diaSemana(f), mejor: elegirMejor(deEse), total: deEse.length, grupos: conId(porBanco(deEse.filter((x) => !siempre.has(x.id)))) };
  });
  const enSemana = (x) => fechas.some((f) => vale(x, f));
  const rubros = [...new Set(propias.map((p) => p.rubro).filter((r) => r && r !== 'otros'))];
  const deHoy = descuentos.filter((x) => x.estado.hoy);
  return {
    clave, nombre, fecha, total: lista.length,
    rubro: rubroDe(propias), logo: logoDe(propias),
    // Mismo nombre en rubros distintos y sin ser una marca: pueden ser dos negocios de ciudades distintas.
    puedenSerVarios: !marca && rubros.length > 1,
    mejorHoy: elegirMejor(deHoy),
    proximo: semana.find((d) => d.mejor && !d.mejor.ajeno)?.fecha ?? semana.find((d) => d.mejor)?.fecha ?? null,
    hoy: conId(porBanco(deHoy)),
    siempre: siempre.size,
    semana,
    cuotas: conId(porBanco(lista.filter((x) => soloCuotas(x) && enSemana(x)))),
    despues: conId(porBanco(lista.filter((x) => !enSemana(x)))),
    promos: lista,
  };
}

/** Los comercios cuyo nombre coincide con lo buscado, para entrar a su página desde el buscador. */
export function comerciosQueCoinciden(todas, { q = '', fecha = hoyAR(), limite = 4 } = {}) {
  const buscado = compacto(q);
  if (buscado.length < 2) return [];
  const juntar = (tipeo) => {
    const hallados = new Map();
    for (const p of todas) {
      const pts = puntaje(p, q, { tipeo });
      if (pts < 45 || vencida(p, fecha)) continue;
      for (const { clave } of comerciosDe(p.comercio)) {
        const x = hallados.get(clave) ?? hallados.set(clave, { clave, pts: 0, n: 0 }).get(clave);
        x.pts = Math.max(x.pts, pts);
        x.n++;
      }
    }
    return hallados;
  };
  let hallados = juntar(false);
  if (!hallados.size && buscado.length >= 5) hallados = juntar(true);
  const exacta = claveComercio(q);
  const elegidos = [...hallados.values()]
    .sort((a, b) => Number(b.clave === exacta) - Number(a.clave === exacta) || b.pts - a.pts || b.n - a.n).slice(0, limite);
  // Se juntan de nuevo sobre todas: "macdonalds" tiene que contar lo mismo que la página.
  const propias = new Map(elegidos.map((x) => [x.clave, new Map()]));
  for (const p of todas) for (const { clave } of comerciosDe(p.comercio)) {
    const m = propias.get(clave);
    if (m && !vencida(p, fecha) && !m.has(claveVisible(p))) m.set(claveVisible(p), p);
  }
  return [...propias].map(([clave, m]) => { const l = [...m.values()]; return { clave, nombre: nombreDe(l, clave), total: l.length, rubro: rubroDe(l), logo: logoDe(l) }; });
}
