// Buscador: "macdonalds" -> promos de McDonald's, marcando si sirven hoy y si tenés el banco.
import { normalizar, compacto, distancia, hoyAR, diaSemana, textoDias, DIAS_LARGOS } from './texto.js';
import { ENTIDADES, RUBROS } from './modelo.js';

const BANCOS = new Set(ENTIDADES.filter((e) => e.tipo === 'banco').map((e) => e.id));

/**
 * ¿Tenés esta promo? Por entidad; las de MODO se pagan desde la app de cada banco: las tenés si
 * marcaste MODO, o si tenés alguno de los bancos que nombra, o (si no nombra ninguno) cualquier banco.
 */
export function loTengo(p, mios) {
  if (!mios.size) return null;
  if (mios.has(p.entidad)) return true;
  if (p.entidad === 'modo') {
    const bancos = p.meta?.bancos ?? [];
    return bancos.length ? bancos.some((b) => mios.has(b)) : [...mios].some((id) => BANCOS.has(id));
  }
  return false;
}

const nombreEntidad = (id) => ENTIDADES.find((e) => e.id === id)?.nombre ?? id;
const nombreRubro = (id) => RUBROS.find((r) => r.id === id)?.nombre ?? id;

/** Puntaje de coincidencia (0 = no coincide). Tolera errores de tipeo en nombres largos. */
export function puntaje(promo, q) {
  if (!q) return 1;
  const qc = compacto(q);
  const com = compacto(promo.comercio);
  if (!qc) return 1;
  if (com === qc) return 100;
  if (com.startsWith(qc)) return 80;
  if (com.includes(qc)) return 60;
  // Errores de tipeo: "macdonalds" vs "mcdonalds"
  if (qc.length >= 5) {
    const tolerancia = qc.length >= 8 ? 2 : 1;
    if (distancia(qc, com.slice(0, qc.length)) <= tolerancia) return 50;
    for (const palabra of normalizar(promo.comercio).split(' ')) {
      if (palabra.length >= 4 && distancia(qc, palabra) <= tolerancia) return 45;
    }
  }
  const qn = normalizar(q);
  if (normalizar(nombreRubro(promo.rubro)).includes(qn) || promo.rubro === qn) return 30;
  if (normalizar(promo.titulo).includes(qn)) return 20;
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

/**
 * @param {any[]} promos
 * @param {{q?: string, fecha?: string, bancos?: string[], rubro?: string, soloHoy?: boolean, soloMios?: boolean, limite?: number}} op
 */
export function buscar(promos, { q = '', fecha = hoyAR(), bancos = [], rubro, soloHoy = false, soloMios = false, limite = 200 } = {}) {
  const mios = new Set(bancos);
  const res = [];
  for (const p of promos) {
    if (p.hasta && p.hasta < fecha) continue;
    if (rubro && p.rubro !== rubro) continue;
    const pts = puntaje(p, q);
    if (!pts) continue;
    const est = estado(p, fecha);
    const tengo = loTengo(p, mios);
    if (soloHoy && !est.hoy) continue;
    if (soloMios && tengo === false) continue;
    res.push({ ...p, meta: undefined, entidadNombre: nombreEntidad(p.entidad), rubroNombre: nombreRubro(p.rubro), estado: est, loTengo: tengo, _pts: pts });
  }
  // Si el nombre aparece tal cual, descartamos las coincidencias por error de tipeo (45-50).
  if (res.some((r) => r._pts >= 60)) for (let i = res.length - 1; i >= 0; i--) if (res[i]._pts === 45 || res[i]._pts === 50) res.splice(i, 1);
  // Primero: mejor coincidencia, después las de hoy, después las mías, después el mayor descuento.
  res.sort((a, b) =>
    b._pts - a._pts ||
    Number(b.estado.hoy) - Number(a.estado.hoy) ||
    Number(b.loTengo === true) - Number(a.loTengo === true) ||
    (b.descuentoPct ?? 0) - (a.descuentoPct ?? 0) ||
    (b.cuotas ?? 0) - (a.cuotas ?? 0));
  return { total: res.length, fecha, dia: DIAS_LARGOS[diaSemana(fecha) - 1], resultados: res.slice(0, limite).map(({ _pts, ...r }) => r) };
}

/** Respuesta en una frase, pensada para Mandarin u otro asistente. */
export function resumen(promos, op) {
  const { resultados, total, dia } = buscar(promos, { ...op, limite: 50 });
  if (!total) return `No encontré promos para "${op.q}".`;
  const hoyMias = resultados.filter((r) => r.estado.hoy && r.loTengo !== false);
  const describir = (r) => {
    const que = [r.descuentoPct ? `${r.descuentoPct}%` : null, r.cuotas ? `${r.cuotas} cuotas sin interés` : null].filter(Boolean).join(' y ') || r.titulo;
    const tope = r.tope?.monto ? ` (tope $${r.tope.monto.toLocaleString('es-AR')})` : '';
    return `${r.comercio}: ${que} con ${r.entidadNombre}${tope}`;
  };
  if (hoyMias.length) {
    return `Hoy ${dia} tenés ${hoyMias.length} promo${hoyMias.length > 1 ? 's' : ''}: ${hoyMias.slice(0, 3).map(describir).join('; ')}.`;
  }
  const otras = resultados.filter((r) => r.loTengo !== false).slice(0, 2);
  if (otras.length) return `Hoy no tenés promo, pero sí ${otras.map((r) => `${describir(r)} (${r.estado.cuando})`).join('; ')}.`;
  return `Hay ${total} promos pero de bancos que no tenés, por ejemplo ${describir(resultados[0])}.`;
}
