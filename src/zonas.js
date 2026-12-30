// Zonas y cercanía: limpia las direcciones que publican los bancos, arma la lista de barrios y
// localidades, y elige promos con un local adherido cerca. Corre al construir la web y en el
// navegador: ni la dirección ni la ubicación de la persona salen de su dispositivo.
import { claveVisible, estado, presentar } from './consulta.js';
import { comoLoTengo } from './tarjetas.js';
import { RESTRICTIVOS } from './requisitos.js';
import { compacto, normalizar } from './texto.js';

// Los bancos usan el nombre oficial del barrio; la gente, el de siempre.
export const OFICIAL = { microcentro: 'san nicolas', tribunales: 'san nicolas', once: 'balvanera', congreso: 'balvanera', abasto: 'balvanera', 'barrio norte': 'recoleta', 'las canitas': 'palermo', devoto: 'villa devoto', urquiza: 'villa urquiza', 'belgrano r': 'belgrano' };
const TODA_CABA = /^(?:caba|capital|capital federal|ciudad autonoma(?: de)? buenos aires|ciudad de buenos aires)$/;

export const km = (a, b) => {
  const r = Math.PI / 180; const x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r); const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};
export const enArgentina = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && p.lat > -55.2 && p.lat < -21.7 && p.lon > -73.6 && p.lon < -53.6;
/** Un punto con dos decimales marca una zona de ~1 km, no una casa: es lo único que se guarda. */
export const aproximar = ({ lat, lon }) => ({ lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 });

const medio = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const claveZona = (x) => normalizar(`${x[1]}|${x[2]}`);

/**
 * Saca las coordenadas que no sirven: las de relleno (un mismo punto para muchas calles, o redondeadas)
 * y las que caen lejos de la localidad que dicen. La dirección queda, porque sirve para buscar por barrio.
 * @param {Map<string, any[][]>} listas clave -> [[dirección, localidad, provincia, lat, lon]]
 */
export function sanear(listas) {
  const limpias = new Map([...listas].map(([k, l]) => [k, l.map(([dir, ...x]) => [dir.replace(/(\b\d+) \1$/, '$1'), ...x])]));
  const calles = new Map();
  const punto = (x) => `${x[3]},${x[4]}`;
  const redondo = (n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-7;
  for (const x of [...limpias.values()].flat()) if (x[3] !== null) (calles.get(punto(x)) ?? calles.set(punto(x), new Set()).get(punto(x))).add(normalizar(x[0]).replace(/\b\d+\b/g, '').trim());
  const borrar = (x) => { x[3] = null; x[4] = null; };
  for (const x of [...limpias.values()].flat()) {
    if (x[3] !== null && (!enArgentina({ lat: x[3], lon: x[4] }) || (redondo(x[3]) && redondo(x[4])) || calles.get(punto(x)).size >= 4)) borrar(x);
  }
  const zonas = new Map();
  for (const x of [...limpias.values()].flat()) if (x[3] !== null && x[1]) (zonas.get(claveZona(x)) ?? zonas.set(claveZona(x), []).get(claveZona(x))).push(x);
  for (const l of zonas.values()) {
    if (l.length < 3) continue;
    const centro = { lat: medio(l.map((x) => x[3])), lon: medio(l.map((x) => x[4])) };
    for (const x of l) if (km(centro, { lat: x[3], lon: x[4] }) > 30) borrar(x);
  }
  return limpias;
}

/** Barrios y localidades con su punto medio: [nombre, provincia, lat, lon, cuántos locales]. */
export function armarLugares(listas) {
  const g = new Map();
  for (const x of [...listas.values()].flat()) {
    if (x[3] === null || !x[1] || x[1].length < 3 || /\d/.test(x[1]) || TODA_CABA.test(normalizar(x[1]))) continue;
    (g.get(claveZona(x)) ?? g.set(claveZona(x), []).get(claveZona(x))).push(x);
  }
  return [...g.values()].map((l) => { const p = aproximar({ lat: medio(l.map((x) => x[3])), lon: medio(l.map((x) => x[4])) }); return [l[0][1], l[0][2], p.lat, p.lon, l.length]; })
    .sort((a, b) => b[4] - a[4]);
}

/** Todo lo que tiene ubicación, en un solo archivo: pedir "los de tal barrio" diría dónde vive la persona. */
export function armarCercanos(listas) {
  const claves = []; const locales = [];
  for (const [k, l] of listas) {
    const con = l.filter((x) => x[3] !== null);
    if (!con.length || con.length * 5 < l.length) continue; // casi toda la lista era de relleno
    claves.push(k);
    for (const [dir, loc, , lat, lon] of con) locales.push([claves.length - 1, lat, lon, dir.replace(/,? *(?:[A-Z]\d{4} ?[A-Z]{0,3},? *)?(?:Cdad\.|Ciudad) Aut[oó]noma de Buenos Aires.*$/, ', CABA'), loc]);
  }
  return { claves, locales };
}

/**
 * "Av. Corrientes 1234, Almagro", "almag", "san martin mendoza" -> lugares posibles, el más probable primero.
 * Los nombres de calle no cuentan: "Belgrano 1500" no es el barrio de Belgrano.
 */
export function buscarLugares(texto, lugares, tope = 6) {
  const partes = String(texto ?? '').slice(0, 120).split(/[,;\n]/).map(normalizar).map((t) => t.trim()).filter(Boolean)
    .map((t) => Object.entries(OFICIAL).reduce((s, [de, a]) => (new RegExp(`\\b${a}\\b`).test(s) ? s : s.replace(new RegExp(`\\b${de}\\b(?! \\d)`), a)), t));
  if (!partes.length || (partes.length === 1 && TODA_CABA.test(partes[0]))) return []; // hace falta el barrio
  const todo = partes.join(' ');
  const out = [];
  for (const l of lugares) {
    const n = normalizar(l[0]).trim(); const prov = normalizar(l[1]).trim();
    let pts = 0;
    for (const [i, t] of partes.entries()) {
      const m = new RegExp(`(?:^| )(?:(calle|av|avda|avenida|pje|pasaje|diagonal|bv|bulevar) (?:general |gral |de |del )?)?${n}(?= (\\d)|$| )`).exec(t);
      if (t === n) pts = Math.max(pts, 60 + i);
      else if (m && !m[1] && !m[2]) pts = Math.max(pts, 30 + n.length + i * 5);
      else if (partes.length === 1 && t.length >= 3 && !/\d/.test(t) && n.startsWith(t)) pts = Math.max(pts, 40);
      else if (partes.length === 1 && t.length >= 4 && !/\d/.test(t) && n.includes(` ${t}`)) pts = Math.max(pts, 20);
    }
    if (!pts) continue;
    if (prov !== n && new RegExp(`\\b${prov}\\b`).test(todo.replace(new RegExp(`\\b${n}\\b`), ' '))) pts += 25;
    if (/\b(?:caba|capital)\b/.test(todo) && prov === 'capital federal') pts += 25;
    out.push({ l, pts: pts + Math.min(l[4], 100) / 20 });
  }
  // "Villa Crespo" no es también Crespo, Entre Ríos.
  return out.sort((a, b) => b.pts - a.pts)
    .filter((x, i, todos) => !todos.slice(0, i).some((y) => y.pts >= 30 && ` ${normalizar(y.l[0])} `.includes(` ${normalizar(x.l[0]).trim()} `) && normalizar(y.l[0]) !== normalizar(x.l[0]) && todo.includes(normalizar(y.l[0]).trim())))
    .slice(0, tope).map(({ l }) => l);
}

/** El barrio o localidad más cercano a un punto; null si no hay ninguno a menos de 25 km. */
export function lugarDe(punto, lugares) {
  let mejor = null; let d = 25;
  for (const l of lugares) { const x = km(punto, { lat: l[2], lon: l[3] }); if (x < d) { d = x; mejor = l; } }
  return mejor;
}

/** Con el punto aproximado, los metros exactos serían mentira. */
export const textoKm = (n) => (n < 1 ? 'a menos de 1 km' : `a unos ${Math.round(n)} km`);

/**
 * Promos de ese día con un local adherido cerca, de mejor a peor y una por comercio.
 * Si en 3 km hay pocas, mira más lejos (hasta 25).
 */
export function promosCerca(promos, cercanos, { punto, fecha, bancos = [], tarjetas = null, gustos = [], tope = 12 }) {
  if (!enArgentina(punto)) return { radio: 0, promos: [] };
  const mejor = new Map(); // clave -> local más cercano
  for (const [i, lat, lon, dir, zona] of cercanos.locales) {
    const d = km(punto, { lat, lon });
    if (d <= 25 && !(mejor.get(cercanos.claves[i])?.km <= d)) mejor.set(cercanos.claves[i], { km: d, dir, zona });
  }
  if (!mejor.size) return { radio: 25, promos: [] };
  const mios = new Set(bancos); const prefiere = new Set(gustos);
  const con = [];
  for (const p of promos) {
    const l = p.locales && mejor.get(p.locales.a);
    if (!l || (!p.descuentoPct && !p.cuotas)) continue;
    const est = estado(p, fecha); const mio = comoLoTengo(p, mios, tarjetas);
    if (!est.hoy || mio.tengo === false) continue;
    const limita = !mio.exclusiva && p.requisitos?.some((r) => RESTRICTIVOS.has(r.tipo)) ? 20 : 0;
    con.push({ p, est, ...mio, l, pts: Math.min(p.descuentoPct ?? 0, 60) + Math.min(p.cuotas ?? 0, 18) * 0.8 + (prefiere.has(p.rubro) ? 40 : 0) - limita });
  }
  for (const radio of [3, 10, 25]) {
    const lista = []; const comercios = new Set(); const rubros = new Map(); const porBanco = new Map(); const vistas = new Set();
    for (const x of con.filter((y) => y.l.km <= radio).sort((a, b) => b.pts - b.l.km / radio * 15 - (a.pts - a.l.km / radio * 15))) {
      const c = compacto(x.p.comercio); const n = rubros.get(x.p.rubro) ?? 0; const e = porBanco.get(x.p.entidad) ?? 0;
      if (e >= 6 && bancos.length !== 1) continue; // variedad de bancos
      if (comercios.has(c) || vistas.has(claveVisible(x.p)) || (n >= 4 && !prefiere.has(x.p.rubro))) continue;
      comercios.add(c); vistas.add(claveVisible(x.p)); rubros.set(x.p.rubro, n + 1); porBanco.set(x.p.entidad, e + 1);
      lista.push({ ...presentar(x), cerca: { km: Math.round(x.l.km * 10) / 10, dir: x.l.dir, zona: x.l.zona } });
      if (lista.length >= tope) break;
    }
    if (lista.length >= 4 || radio === 25) return { radio, promos: lista };
  }
}
