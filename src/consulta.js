// Buscador: "macdonalds" -> promos de McDonald's, marcando si sirven hoy y si tenés el banco.
import { normalizar, compacto, distancia, hoyAR, diaSemana, textoDias, DIAS_LARGOS, sinCss, ultimoDia } from './texto.js';
import { ENTIDADES, RUBROS } from './modelo.js';

const BANCOS = new Set(ENTIDADES.filter((e) => e.tipo === 'banco').map((e) => e.id));

/**
 * ¿Tenés esta promo? Por entidad. Las de MODO se pagan desde la app de cada banco: si nombra bancos,
 * hace falta tener uno de esos (null = no se sabe, porque marcaste solo MODO); si no, MODO o cualquier banco.
 */
export function loTengo(p, mios) {
  if (!mios.size) return null;
  if (p.entidad === 'modo' && p.meta?.bancos?.length) {
    if (p.meta.bancos.some((b) => mios.has(b))) return true;
    return mios.has('modo') && ![...mios].some((id) => BANCOS.has(id)) ? null : false;
  }
  if (mios.has(p.entidad) || p.entidad === 'todos') return true; // "todos los medios": la tiene cualquiera
  return p.entidad === 'modo' && [...mios].some((id) => BANCOS.has(id));
}

const nombreEntidad = (id) => ENTIDADES.find((e) => e.id === id)?.nombre ?? id;
/** Los bancos que pide una promo de MODO: "solo Banco Ciudad", "solo Macro o Galicia", "solo algunos bancos"; '' si vale con todos. */
export function soloBancos(p) {
  const b = p.entidad === 'modo' ? (p.meta?.bancos ?? []).filter((x) => ENTIDADES.some((e) => e.id === x)) : [];
  return !b.length ? '' : b.length > 3 ? 'solo algunos bancos' : `solo ${b.map(nombreEntidad).join(', ').replace(/, ([^,]+)$/, ' o $1')}`;
}
const nombreRubro = (id) => RUBROS.find((r) => r.id === id)?.nombre ?? id;

// Textos normalizados de cada promo, calculados una sola vez (con 50 mil promos importa).
const cacheTextos = new WeakMap();
function textos(p) {
  let t = cacheTextos.get(p);
  if (!t) {
    const n = normalizar(p.comercio);
    t = { com: n.replace(/\s+/g, ''), palabras: n.split(' ').filter((w) => w.length >= 4), rubro: normalizar(nombreRubro(p.rubro)), titulo: normalizar(p.titulo) };
    cacheTextos.set(p, t);
  }
  return t;
}

// La búsqueda se normaliza una vez, no una por promo.
let ultima = { q: null };
const preparar = (q) => (ultima.q === q ? ultima : (ultima = { q, qc: compacto(q), qn: normalizar(q) }));

/**
 * Puntaje de coincidencia (0 = no coincide). Con `tipeo`, tolera errores en nombres largos
 * ("macdonalds" vs "mcdonalds"); buscar() lo usa solo si no hubo coincidencias directas.
 */
export function puntaje(promo, q, { tipeo = true } = {}) {
  if (!q) return 1;
  const { qc, qn } = preparar(q);
  if (!qc) return 1;
  const t = textos(promo);
  if (t.com === qc) return 100;
  if (t.com.startsWith(qc)) return 80;
  if (t.com.includes(qc)) return 60;
  if (tipeo && qc.length >= 5 && qc.length <= 40) {
    const tolerancia = qc.length >= 8 ? 2 : 1;
    if (distancia(qc, t.com.slice(0, qc.length)) <= tolerancia) return 50;
    for (const palabra of t.palabras) if (distancia(qc, palabra) <= tolerancia) return 45;
  }
  if (t.rubro.includes(qn) || promo.rubro === qn) return 30;
  if (t.titulo.includes(qn)) return 20;
  return 0;
}

/** Estado de una promo para una fecha: vigente, si aplica ese día y cuándo sí. */
export function estado(promo, fecha) {
  const dia = diaSemana(fecha);
  const empezo = !promo.desde || promo.desde <= fecha;
  const sigue = !promo.hasta || promo.hasta >= fecha;
  const diaOk = !promo.dias?.length || promo.dias.includes(dia);
  const hoySirve = empezo && sigue && diaOk;
  let cuando;
  if (!empezo) cuando = `empieza el ${promo.desde}`;
  else if (!sigue) cuando = 'vencida';
  else if (hoySirve) cuando = 'hoy sí';
  else cuando = `otro día: ${textoDias(promo.dias)}`;
  return { hoy: hoySirve, cuando };
}

/** Promo lista para mostrar, con nombres y estado. */
export const presentar = ({ p, est, tengo }) => ({ ...p, titulo: sinCss(p.titulo), condiciones: sinCss(p.condiciones), meta: undefined, ultimo: ultimoDia(p), entidadNombre: nombreEntidad(p.entidad), rubroNombre: nombreRubro(p.rubro), estado: est, loTengo: tengo, ...(soloBancos(p) ? { soloBancos: soloBancos(p) } : {}) });

function candidatos(promos, { q, fecha, mios, rubro, soloHoy, soloMios }, tipeo) {
  const res = [];
  for (const p of promos) {
    if (p.hasta && (p.hasta < fecha || ultimoDia(p) < fecha)) continue; // vencida, o sin más días útiles
    if (rubro && p.rubro !== rubro) continue;
    const pts = puntaje(p, q, { tipeo });
    if (!pts) continue;
    const est = estado(p, fecha);
    const tengo = loTengo(p, mios);
    if (soloHoy && !est.hoy) continue;
    if (soloMios && tengo === false) continue;
    res.push({ p, pts, est, tengo });
  }
  return res;
}

/**
 * @param {any[]} promos
 * @param {{q?: string, fecha?: string, bancos?: string[], rubro?: string, soloHoy?: boolean, soloMios?: boolean, limite?: number}} op
 */
/** Los bancos publican la misma promo varias veces: esta clave junta las que se verían iguales. */
const claves = new WeakMap();
export function claveVisible(p) {
  let k = claves.get(p);
  if (!k) claves.set(p, k = JSON.stringify([p.entidad, p.comercio?.toLowerCase(), p.descuentoPct, p.cuotas, p.tope, p.dias, p.medios, p.hasta, p.meta?.bancos, p.requisitos?.map((r) => r.texto)]));
  return k;
}

export function buscar(promos, { q = '', fecha = hoyAR(), bancos = [], rubro, soloHoy = false, soloMios = false, limite = 200 } = {}) {
  const op = { q, fecha, mios: new Set(bancos), rubro, soloHoy, soloMios };
  // Primero sin tolerancia a errores (rápido); si nada coincide con el nombre, probamos con tipeo.
  let res = candidatos(promos, op, false);
  if (q && !res.some((r) => r.pts >= 60) && compacto(q).length >= 5) res = candidatos(promos, op, true);
  // Primero: mejor coincidencia, después las de hoy, después las mías, después el mayor descuento.
  res.sort((a, b) =>
    b.pts - a.pts ||
    Number(b.est.hoy) - Number(a.est.hoy) ||
    Number(b.tengo === true) - Number(a.tengo === true) ||
    (b.p.descuentoPct ?? 0) - (a.p.descuentoPct ?? 0) ||
    (b.p.cuotas ?? 0) - (a.p.cuotas ?? 0));
  const vistas = new Set();
  res = res.filter(({ p }) => { const k = claveVisible(p); return !vistas.has(k) && vistas.add(k); });
  return {
    total: res.length,
    hoyTuyas: res.filter((r) => r.est.hoy && r.tengo !== false).length,
    fecha,
    dia: DIAS_LARGOS[diaSemana(fecha) - 1],
    resultados: res.slice(0, limite).map(presentar),
  };
}

/** Las promos de un aviso, en su orden y sin las que ya vencieron. */
export function porIds(promos, { ids, fecha = hoyAR(), bancos = [] }) {
  const mios = new Set(bancos); const puesto = new Map(ids.slice(0, 10).map((id, i) => [id, i]));
  return promos.filter((p) => puesto.has(p.id) && !(p.hasta && ultimoDia(p) < fecha)).sort((a, b) => puesto.get(a.id) - puesto.get(b.id))
    .map((p) => presentar({ p, est: estado(p, fecha), tengo: loTengo(p, mios) }));
}

/** Respuesta en una frase, pensada para Mandarin u otro asistente. */
export function resumen(promos, op, r = buscar(promos, { ...op, limite: 50 })) {
  const { resultados, total, dia } = r;
  if (!total) return `No encontré promos para "${op.q}".`;
  const hoyMias = resultados.filter((r) => r.estado.hoy && r.loTengo !== false);
  const describir = (r) => {
    const que = [r.descuentoPct ? `${r.descuentoPct}%` : null, r.cuotas ? `${r.cuotas} cuotas sin interés` : null].filter(Boolean).join(' y ') || r.titulo;
    const tope = r.tope?.monto ? ` (tope $${r.tope.monto.toLocaleString('es-AR')})` : '';
    return `${r.comercio}: ${que} con ${r.entidadNombre}${r.soloBancos ? ` (${r.soloBancos})` : ''}${tope}`;
  };
  if (hoyMias.length) {
    const n = r.hoyTuyas ?? hoyMias.length;
    return `Hoy ${dia} tenés ${n} promo${n > 1 ? 's' : ''}: ${hoyMias.slice(0, 3).map(describir).join('; ')}.`;
  }
  const otras = resultados.filter((r) => r.loTengo !== false).slice(0, 2);
  if (otras.length) return `Hoy no tenés promo, pero sí ${otras.map((r) => `${describir(r)} (${r.estado.cuando})`).join('; ')}.`;
  return `Hay ${total} promos pero de bancos que no tenés, por ejemplo ${describir(resultados[0])}.`;
}
