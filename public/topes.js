// Topes y reintegros: qué dicen las condiciones de cada promo, cuánto tope queda según lo que la persona anotó
// y qué plata falta que le devuelvan. Solo cuentas: no guarda ni dibuja nada.
const DIA = 86_400_000;
const PLAZO = 30; // la mayoría de los bancos dice "hasta 30 días"
const REPREGUNTA = 7;
const plano = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
const redondo = (n) => Math.round(n * 100) / 100;
const mediodia = (iso) => Date.parse(`${iso}T12:00:00Z`);
export const sumarDias = (iso, n) => new Date(mediodia(iso) + n * DIA).toISOString().slice(0, 10);
/** Hoy en Argentina, aunque el teléfono esté en otra zona horaria: los topes se renuevan con esa hora. */
export const hoyAR = (ahora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);

// ---------- Lo que dicen las condiciones ----------
export const CADA = ['compra', 'dia', 'semana', 'mes', 'vigencia'];
const NOMBRE = { compra: 'Por compra', dia: 'Diario', semana: 'Semanal', mes: 'Mensual', vigencia: 'Por vigencia' };

/** "Mensual" → 'mes', "Por compra" → 'compra'… null si no dice cada cuánto ("Cliente", vacío). */
export function cadaCuanto(frecuencia) {
  const t = plano(frecuencia);
  return /compra|transac|operaci/.test(t) ? 'compra' : /diari|\bdia\b/.test(t) ? 'dia' : /seman/.test(t) ? 'semana' : /mensu|\bmes\b/.test(t) ? 'mes' : /vigencia/.test(t) ? 'vigencia' : null;
}
// En una frase entera se pide "por…": "con la compra de un hotel" no es un tope por compra.
function cadaEnFrase(t) {
  if (/(?:por|en) (?:cada )?(?:compra|transaccion|operacion|ticket)\b/.test(t)) return 'compra';
  if (/diari[oa]|por dia\b/.test(t)) return 'dia';
  if (/seman|por (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.test(t)) return 'semana';
  if (/mensual|(?:por|al) mes\b/.test(t)) return 'mes';
  return /vigencia|mientras dure|unica vez|total (?:de la )?promocion/.test(t) ? 'vigencia' : null;
}

/** Días corridos hasta que devuelven la plata, si lo dice. "10 días hábiles" son dos semanas. */
function leerPlazo(t) {
  if (/acreditacion: inmediat/.test(t)) return 1;
  const m = /(?:acreditacion|acreditad[oa]s?|acreditara\w*|acredita\b|reflejad[oa]s?|reflejara\w*|reintegro (?:se|sera))[^.]{0,160}?\b(\d{1,3}) ?(dias?|hs|horas|resumenes)\b( habiles)?/.exec(t);
  if (!m) return null;
  const n = Number(m[1]);
  const dias = /^h/.test(m[2]) ? Math.ceil(n / 24) : m[2] === 'resumenes' ? n * 30 : m[3] ? Math.ceil(n * 7 / 5) : n;
  return dias >= 1 && dias <= 180 ? dias : null;
}

/**
 * Lo que se sabe del tope y del reintegro leyendo la letra chica. Se calcula al armar la web, con el texto entero.
 * avisoTope (solo si hay % y no hay monto): 'sin' = la promo dice que no tiene; 'letra' = lo nombra pero no se pudo leer; 'no' = no lo informa.
 * cobro: 'momento' (se descuenta al pagar) o 'reintegro' (lo devuelven); falta si no se sabe.
 */
export function leerCondiciones(p) {
  const t = plano([p.titulo, p.condiciones].filter(Boolean).join(' . '));
  const r = {};
  if (!(p.descuentoPct > 0)) return r;
  const m = /tope\b([^$.]{0,60})\$ ?(\d{1,3}(?:\.\d{3})+|\d+)([^$.]{0,70})/.exec(t);
  const sinTope = /\bsin (?:tope|limite)s?\b(?! (?:de|en) (?!reintegro|descuento|devolucion|ahorro|bonificacion))/.test(t);
  if (p.tope?.monto > 0) {
    // "Cliente" o vacío: a veces el texto sí dice cada cuánto.
    const cada = !cadaCuanto(p.tope.frecuencia) && m ? cadaEnFrase(`${m[1]} ${m[3]}`) : null;
    if (cada) r.tope = { ...p.tope, frecuencia: NOMBRE[cada] };
  } else if (sinTope) r.avisoTope = 'sin';
  else if (m && !/u[s$]d?\s*$/.test(m[1])) r.tope = { monto: Number(m[2].replace(/\./g, '')), frecuencia: NOMBRE[cadaEnFrase(`${m[1]} ${m[3]}`)] ?? null };
  else r.avisoTope = /\btope\b/.test(t) ? 'letra' : 'no';
  if (/\bunificado\b|tope[^.]{0,60}compartid|compartid[^.]{0,40}\btope/.test(t)) r.topeCompartido = true;

  if (/en el acto\b|en el momento\b(?! del? )|descuento[^.]{0,40}en el momento\b|al momento de finalizar la compra|descuento (?:\w+ ){0,3}en (?:la )?(?:linea de )?cajas?\b/.test(t)) r.cobro = 'momento';
  else if (/reintegr(?!able)|cashback|tope (?:maximo )?de devolucion|acreditacion: /.test(t)) {
    r.cobro = 'reintegro';
    const plazo = leerPlazo(t);
    if (plazo) r.plazo = plazo;
  }
  return r;
}

export const AVISO_TOPE = { sin: 'Sin tope', no: 'El banco no informa el tope', letra: 'Mirá el tope en las condiciones' };
/** Para las que no traen monto. '' si no tiene % o si todavía no se leyeron sus condiciones. */
export function avisoTope(p) {
  if (!(p.descuentoPct > 0) || p.tope?.monto) return '';
  return AVISO_TOPE[p.avisoTope ?? (p.condiciones ? leerCondiciones(p).avisoTope : '')] ?? '';
}

// ---------- Lo que queda de tope ----------
/** El tramo en el que cuenta una fecha: dos fechas con el mismo tramo comparten tope. */
export function tramo(cada, fecha) {
  if (cada === 'dia') return fecha;
  if (cada === 'semana') return sumarDias(fecha, 1 - (new Date(mediodia(fecha)).getUTCDay() || 7)); // el lunes
  if (cada === 'vigencia') return 'todo';
  return fecha.slice(0, 7);
}
/** Primer día del tramo siguiente; null si no se renueva o no se sabe. */
export function seRenueva(cada, hoy) {
  if (cada === 'dia') return sumarDias(hoy, 1);
  if (cada === 'semana') return sumarDias(tramo('semana', hoy), 7);
  if (cada !== 'mes') return null;
  const [a, m] = hoy.split('-').map(Number);
  return new Date(Date.UTC(a, m, 1, 12)).toISOString().slice(0, 10);
}

export const topeDe = (promo) => (promo?.tope?.monto > 0 ? { monto: promo.tope.monto, cada: cadaCuanto(promo.tope.frecuencia) } : null);

/**
 * Recalcula el ahorro de cada compra. Con varias de la misma promo en el mismo tramo, el tope se reparte en orden:
 * la primera se lleva lo que le toca y las siguientes, lo que quede. Las que no tienen % o monto quedan como estaban.
 */
export function repartirTope(compras) {
  const gastado = new Map();
  const listas = new Map();
  // Vienen de la más nueva a la más vieja; el tope se consume al revés.
  for (const { c } of compras.map((c, i) => ({ c, i })).sort((a, b) => a.c.fecha.localeCompare(b.c.fecha) || b.i - a.i)) {
    if (!c.monto || !(c.pct > 0)) { listas.set(c, c); continue; }
    const bruto = c.monto * Math.min(c.pct, 100) / 100;
    let ahorro = bruto;
    if (c.tope) {
      ahorro = Math.min(bruto, c.tope.monto);
      if (CADA.includes(c.tope.cada) && c.tope.cada !== 'compra') {
        const k = JSON.stringify([c.promo, c.tope.cada, tramo(c.tope.cada, c.fecha)]);
        ahorro = Math.min(ahorro, Math.max(0, c.tope.monto - (gastado.get(k) ?? 0)));
        gastado.set(k, (gastado.get(k) ?? 0) + ahorro);
      }
    }
    listas.set(c, { ...c, ahorro: Math.round(ahorro) });
  }
  return compras.map((c) => listas.get(c));
}

/**
 * Cuánto tope queda hoy de una promo.
 * @param {{promo: string, tope: {monto: number, cada: string|null}, desde?: string|null, banco?: string, comercio?: string}} x
 * @returns {{monto, cada, usado, queda, compras, sinMonto, otros, renueva} | null} null si no tiene tope.
 *   Sin frecuencia (cada: null) se cuenta por mes, que es lo más común, y hay que avisarlo.
 */
export function topeRestante({ promo, tope, desde, banco, comercio }, compras, hoy) {
  if (!tope) return null;
  const { monto, cada } = tope;
  const esAhora = (c) => c.fecha <= hoy && tramo(cada, c.fecha) === tramo(cada, hoy) && (cada !== 'vigencia' || !desde || c.fecha >= desde);
  const mias = compras.filter((c) => c.promo === promo && esAhora(c));
  const suma = (l) => l.reduce((t, c) => t + (c.ahorro ?? 0), 0);
  const usado = cada === 'compra' ? 0 : Math.min(monto, suma(mias));
  // Mismo banco y mismo tope en otro comercio: puede ser una sola bolsa.
  const otros = cada === 'compra' ? 0 : suma(compras.filter((c) => c.promo !== promo && c.banco === banco && c.comercio !== comercio && c.tope?.monto === monto && c.tope.cada === cada && esAhora(c)));
  return { monto, cada, usado, queda: redondo(monto - usado), compras: mias.length, sinMonto: mias.filter((c) => c.ahorro === null).length, otros, renueva: seRenueva(cada, hoy) };
}

/** Las promos con tope que usó en este tramo y siguen vigentes, de lo último usado a lo más viejo. */
export function topesEnUso(compras, hoy) {
  const vistas = new Set();
  return compras.filter((c) => c.promo && c.fecha <= hoy && !vistas.has(c.promo) && vistas.add(c.promo))
    .filter((c) => c.tope && c.tope.cada !== 'nose' && (!c.hasta || c.hasta >= hoy))
    .map((c) => ({ compra: c, ...topeRestante({ ...c, tope: c.tope }, compras, hoy) }))
    .filter((x) => x.compras);
}

// ---------- Reintegros ----------
/** Hasta cuándo es normal esperar la plata. */
export const esperarHasta = (c) => sumarDias(c.fecha, c.plazo ?? PLAZO);
const falta = (c) => c.cobro === 'reintegro' && c.estado === 'pendiente' && c.ahorro !== 0; // con el tope agotado no hay nada que devolver
export const pendientes = (compras) => compras.filter(falta);
/** Las que ya deberían haber llegado y toca preguntar, de la más vieja a la más nueva. */
export const porPreguntar = (compras, hoy) => compras.filter((c) => falta(c) && hoy > (c.preguntar ?? esperarHasta(c))).sort((a, b) => a.fecha.localeCompare(b.fecha));

/** @param {'si'|'todavia'|'no'} que */
export function responder(compras, id, que, hoy) {
  return compras.map((c) => (c.id !== id ? c : que === 'todavia' ? { ...c, estado: 'pendiente', preguntar: sumarDias(hoy, REPREGUNTA - 1) } : { ...c, estado: que, preguntar: null }));
}

/** Lo que elige en el formulario: '' no sabe, 'momento', o el estado del reintegro ('pendiente', 'si', 'no'). */
export const comoDe = (c) => (c.cobro === 'momento' ? 'momento' : c.cobro === 'reintegro' ? c.estado ?? 'pendiente' : '');
export const conComo = (como) => (como === 'momento' ? { cobro: 'momento', estado: null } : ['pendiente', 'si', 'no'].includes(como) ? { cobro: 'reintegro', estado: como } : { cobro: null, estado: null });

/** Cambia una compra. Si cambió la fecha o el reintegro, la pregunta arranca de nuevo. */
export function editar(compras, id, { monto, fecha, como }) {
  return compras.map((c) => {
    if (c.id !== id) return c;
    const n = { ...c, monto, fecha, ...(como === undefined ? {} : conComo(como)) };
    if (n.fecha !== c.fecha || n.estado !== c.estado) n.preguntar = null;
    if (!monto) n.ahorro = null;
    return n;
  });
}
