// Decide qué se le avisa hoy a cada persona. Como mucho un aviso por día; si no hay nada útil o nuevo, ninguno.
import { createHash } from 'node:crypto';
import { estado, loTengo, soloBancos } from '../consulta.js';
import { ENTIDADES, RUBROS } from '../modelo.js';
import { candidatasPortada } from '../portada-datos.js';
import { portada } from '../portada.js';
import { requisitos, RESTRICTIVOS } from '../requisitos.js';
import { compacto, normalizar, ultimoDia } from '../texto.js';

export const MAX = 4;             // promos por aviso
export const DIAS_SIN_REPETIR = 6; // una promo de todos los martes vuelve al martes siguiente; una diaria, una vez por semana

const RUBROS_OK = new Set(RUBROS.map((r) => r.id).filter((r) => r !== 'otros'));
const lista = (v, max, ok) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && ok(x)))].slice(0, max) : []);
/** Lo guardado se valida otra vez acá, aunque las reglas ya lo controlen. */
export const validarPreferencias = (d) => ({
  resumen: d?.resumen === true,
  favoritos: d?.favoritos === true,
  comercios: lista(d?.comercios, 10, (x) => /^[a-z0-9&][a-z0-9& ]{1,39}$/.test(x)),
  rubros: lista(d?.rubros, 14, (x) => RUBROS_OK.has(x)),
});
export const validarBancos = (d) => lista(d?.bancos, 80, (x) => /^[a-z0-9]{2,30}$/.test(x));

/** Reconoce la misma promo aunque el banco le cambie el código, el tope o la fecha de fin. */
export const huellaAviso = (p) => createHash('sha256').update(JSON.stringify([p.entidad, compacto(p.comercio), p.descuentoPct ?? 0, p.cuotas ?? 0])).digest('hex').slice(0, 8);

/** Lo que ya se avisó: ["2026-12-29:a1b2c3d4", ...], sin lo viejo. */
export function vigentes(claves, hoy) {
  const desde = new Date(Date.parse(`${hoy}T12:00:00Z`) - DIAS_SIN_REPETIR * 86_400_000).toISOString().slice(0, 10);
  return (Array.isArray(claves) ? claves : []).filter((x) => /^\d{4}-\d\d-\d\d:[0-9a-f]{8}$/.test(x) && x.slice(0, 10) >= desde && x.slice(0, 10) <= hoy);
}

/** Palabras enteras ("dia" no es "Diadora"), o pegadas si el nombre es largo ("mcdonald" es "McDonald's"). */
export function esDelComercio(p, buscado) {
  const n = normalizar(p.comercio);
  if (` ${n} `.includes(` ${buscado} `)) return true;
  const b = compacto(buscado);
  return b.length >= 5 ? compacto(n).startsWith(b) : compacto(n) === b;
}

const util = (p, hoy, mios) => estado(p, hoy).hoy && loTengo(p, mios) === true && !p.requisitos?.some((r) => RESTRICTIVOS.has(r.tipo)) && (p.descuentoPct > 0 || p.cuotas > 1);

/** Prepara una vez las promos del día; después se consulta por persona. */
export function prepararDia(promos, hoy) {
  const deHoy = promos.filter((p) => p.comercio && estado(p, hoy).hoy && (!p.hasta || ultimoDia(p) >= hoy)).map((p) => { const r = requisitos(p); return r.length ? { ...p, requisitos: r } : p; });
  return { hoy, deHoy, mejores: candidatasPortada(deHoy, { hoy }) };
}

const nombreEntidad = (id) => ENTIDADES.find((e) => e.id === id)?.nombre ?? id;
const corto = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
function renglon(p) {
  const que = p.descuentoPct ? `${p.descuentoPct}%` : `${p.cuotas} cuotas sin interés`;
  const tope = p.descuentoPct && p.tope?.monto ? `, tope $${Math.round(p.tope.monto).toLocaleString('es-AR')}` : '';
  return `${corto(p.comercio, 32)}: ${que} con ${nombreEntidad(p.entidad)}${soloBancos(p) ? ` (${soloBancos(p)})` : ''}${tope}`;
}

/**
 * @param {ReturnType<typeof prepararDia>} dia
 * @param {{preferencias: ReturnType<typeof validarPreferencias>, bancos: string[], claves?: string[]}} persona
 * @returns {{mensaje: {titulo: string, texto: string, ids: string[], fecha: string}, claves: string[]} | null}
 */
export function armarAviso({ hoy, deHoy, mejores }, { preferencias, bancos, claves = [] }) {
  if (!bancos.length) return null; // sin bancos no se sabe qué le sirve
  const mios = new Set(bancos);
  const previas = vigentes(claves, hoy);
  const usadas = new Set(previas.map((x) => x.slice(11)));
  const comercios = new Set(); const elegidas = [];
  const tomar = (p) => {
    const h = huellaAviso(p); const c = compacto(p.comercio);
    if (elegidas.length >= MAX || usadas.has(h) || comercios.has(c) || String(p.id).length > 300) return false;
    usadas.add(h); comercios.add(c); elegidas.push({ p, h });
    return true;
  };
  const mejorPrimero = (a, b) => (b.descuentoPct ?? 0) - (a.descuentoPct ?? 0) || (b.tope?.monto ?? 0) - (a.tope?.monto ?? 0) || (b.cuotas ?? 0) - (a.cuotas ?? 0);
  if (preferencias.favoritos) {
    for (const c of preferencias.comercios) deHoy.filter((p) => esDelComercio(p, c) && util(p, hoy, mios)).sort(mejorPrimero).some(tomar);
    for (const r of preferencias.rubros) mejores.filter((p) => p.rubro === r && util(p, hoy, mios)).sort((a, b) => b.pts - a.pts).some(tomar);
  }
  const suyas = elegidas.length;
  if (preferencias.resumen) portada(mejores.filter((p) => util(p, hoy, mios)), { fecha: hoy, bancos, porFila: 40, largo: 0 }).mejores.forEach(tomar);
  if (!elegidas.length) return null;
  const n = elegidas.length;
  const titulo = suyas ? `Hoy hay promo en ${corto(elegidas[0].p.comercio, 32)}${n > 1 ? ' y más' : ''}` : n > 1 ? 'Buen olfato: hoy te sirven estas' : 'Buen olfato: hoy te sirve esta';
  return {
    mensaje: { titulo, texto: elegidas.map(({ p }) => renglon(p)).join('\n'), ids: elegidas.map(({ p }) => p.id), fecha: hoy },
    claves: [...previas, ...elegidas.map(({ h }) => `${hoy}:${h}`)],
  };
}
