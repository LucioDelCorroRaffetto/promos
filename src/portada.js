// Arma la portada: filas por rubro y una lista larga para seguir mirando, sin repetir comercios.
// Corre igual en el servidor y en el navegador.
import { estado, presentar } from './consulta.js';
import { comoLoTengo } from './tarjetas.js';
import { ultimoDia } from './texto.js';

const ORDEN = ['supermercados', 'gastronomia', 'indumentaria', 'combustible', 'farmacia', 'hogar', 'viajes', 'transporte', 'entretenimiento', 'belleza', 'mascotas', 'educacion', 'shopping'];
const clave = (p) => (p.marca ?? p.comercio ?? '').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

/** Los mejores primero, uno por comercio, alternando bancos (cada repetición de un banco baja un poco). */
function variar(lista, tope, { porRubro = Infinity } = {}) {
  const porBanco = new Map();
  const orden = [...lista].sort((a, b) => b.pts - a.pts).map((x) => {
    const i = porBanco.get(x.p.entidad) ?? 0; porBanco.set(x.p.entidad, i + 1);
    return { x, v: x.pts - Math.min(i * 6, 48) };
  }).sort((a, b) => b.v - a.v);
  const comercios = new Set(); const rubros = new Map(); const out = [];
  for (const { x } of orden) {
    const c = clave(x.p); const r = rubros.get(x.p.rubro) ?? 0;
    if (comercios.has(c) || r >= porRubro) continue;
    comercios.add(c); rubros.set(x.p.rubro, r + 1); out.push(x);
    if (out.length >= tope) break;
  }
  return out;
}

/** @param {any[]} promos promos con `pts` (ver portada-datos.js) */
export function portada(promos, { fecha, bancos = [], tarjetas = null, porFila = 12, largo = 400 } = {}) {
  const mios = new Set(bancos);
  const sirven = []; const ajenas = [];
  for (const p of promos) {
    const est = estado(p, fecha);
    if (!est.hoy) continue;
    const mio = comoLoTengo(p, mios, tarjetas);
    // Las exclusivas arrancan 15 puntos más abajo (portada-datos.js): si son para vos, los recuperan.
    (mio.tengo === false ? ajenas : sirven).push({ p, est, ...mio, pts: (p.pts ?? 0) + (mio.exclusiva ? 15 : 0) });
  }
  const usadas = new Set();
  const tomar = (lista) => lista.map((x) => { usadas.add(x.p.id); return presentar(x); });
  const libres = (rubro) => sirven.filter((x) => !usadas.has(x.p.id) && (!rubro || x.p.rubro === rubro));
  const mejores = tomar(variar(sirven, porFila, { porRubro: 2 }));
  // Las que terminan ese día o el siguiente, contando solo los días en que sirven.
  const manana = new Date(Date.parse(`${fecha}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const porVencer = variar(libres().filter((x) => x.p.hasta && ultimoDia(x.p) <= manana), porFila, { porRubro: 3 });
  const terminan = porVencer.length >= 3 ? tomar(porVencer) : [];
  const filas = [];
  for (const rubro of ORDEN) {
    const items = variar(libres(rubro), porFila);
    if (items.length >= 3) filas.push({ rubro, items: tomar(items) });
  }
  const resto = variar(libres(), largo);
  if (mios.size && resto.length < largo) resto.push(...variar(ajenas, largo - resto.length));
  return { mejores, terminan, filas, mas: resto.map(presentar) };
}
