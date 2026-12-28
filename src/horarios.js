// A qué hora publica cada banco. Casi ninguno lo dice, así que se deduce: si una promo no estaba en la
// lectura de las 9 y sí en la de las 12, apareció entre esas horas. Banco Nación sí informa la hora
// en que cargó cada promo.
//   npm run horarios                  -> resumen de lo registrado
//   node src/horarios.js promos.json  -> lo mismo, con otro archivo
import { pathToFileURL } from 'node:url';

const HORA = 3_600_000;
const GUARDAR = 90 * 24 * HORA;
/** Con más de esto entre lecturas no se sabe la hora, solo el día. */
const MAXIMO = 9 * HORA;

/** La hora de Argentina (UTC-3 todo el año), de 0 a 23. */
export const horaAR = (ms) => Math.floor((((ms / HORA - 3) % 24) + 24) % 24);

/**
 * Suma lo que apareció en esta lectura: [lectura anterior, esta lectura, cuántas nuevas].
 * La primera lectura de un banco, y las sospechosas, no dicen nada.
 */
export function anotar(registro, { antes, ahora, nuevas, sospechosa = false }) {
  const t = Date.parse(ahora); const desde = Date.parse(antes ?? '');
  const lista = (Array.isArray(registro) ? registro : []).filter((x) => Array.isArray(x) && t - Date.parse(x[1]) < GUARDAR);
  if (nuevas > 0 && !sospechosa && desde < t) lista.push([antes, ahora, nuevas]);
  return lista;
}

/**
 * Por banco: cuántas veces aparecieron promos en cada hora. Cada tanda cuenta una vez, repartida entre las
 * horas en que pudo salir: así un banco que cargó 400 juntas no tapa al resto de los días.
 */
export function resumir(fuentes, promos = []) {
  const out = {};
  const sumar = (id, clase, h, peso) => { (out[id] ??= { clase, horas: Array(24).fill(0), tandas: 0, sinHora: 0 }).horas[h] += peso; };
  const exactas = new Map();
  for (const p of promos) {
    const t = Date.parse(p.meta?.cargadaEl ?? '');
    if (t) (exactas.get(p.fuente) ?? exactas.set(p.fuente, []).get(p.fuente)).push(t);
  }
  for (const [id, l] of exactas) { for (const t of l) sumar(id, 'exacta', horaAR(t), 1); out[id].tandas = l.length; }
  for (const [id, f] of Object.entries(fuentes ?? {})) {
    if (exactas.has(id)) continue;
    for (const [antes, ahora] of f?.apariciones ?? []) {
      const a = Date.parse(antes); const b = Date.parse(ahora);
      if (!(a < b)) continue;
      sumar(id, 'deducida', 0, 0);
      if (b - a > MAXIMO) { out[id].sinHora++; continue; }
      out[id].tandas++;
      const horas = []; for (let t = a; t < b; t += HORA) horas.push(horaAR(t));
      for (const h of horas) sumar(id, 'deducida', h, 1 / horas.length);
    }
  }
  return out;
}

/** El tramo de 3 horas con más movimiento, o null si todavía no hay datos. */
export function tramo(horas) {
  const total = horas.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const suma = (h) => horas[h] + horas[(h + 1) % 24] + horas[(h + 2) % 24];
  const desde = horas.reduce((m, _, h) => (suma(h) > suma(m) + 1e-9 ? h : m), 0);
  return { desde, hasta: (desde + 3) % 24, parte: suma(desde) / total };
}

export function texto(fuentes, promos) {
  const r = resumir(fuentes, promos);
  const lineas = Object.entries(r).sort((a, b) => b[1].tandas - a[1].tandas).map(([id, x]) => {
    const t = tramo(x.horas);
    const como = x.clase === 'exacta' ? `${x.tandas} promos con hora` : `${x.tandas} tandas${x.sinHora ? `, ${x.sinHora} sin hora` : ''}`;
    return `  ${id.padEnd(12)} ${t ? `más entre las ${t.desde} y las ${t.hasta} (${Math.round(t.parte * 100)}%)` : 'todavía no se sabe'} · ${como}`;
  });
  return lineas.length ? `Horarios en que aparecen promos (hora argentina):\n${lineas.join('\n')}` : 'Todavía no hay horarios registrados.';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { cargar, ARCHIVO } = await import('./almacen.js');
  const d = await cargar(process.argv[2] ?? ARCHIVO);
  console.log(texto(d.fuentes, d.promos));
}
