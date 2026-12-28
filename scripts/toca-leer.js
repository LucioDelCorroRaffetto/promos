// Lo usa la corrida de la nube (.github/workflows/actualizar.yml).
//   node scripts/toca-leer.js data/promos.json            -> sale con 0 si ya toca leer los bancos
//   node scripts/toca-leer.js data/promos.json --fallas   -> sale con 1 si algún banco falla hace 3 días o más
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DIA = 86_400_000;
const CERO = 3 * 3_600_000; // la medianoche de Argentina, en UTC: a esa hora aparecen las promos que arrancan ese día

/** ¿Falta la lectura general de hoy? Sin ese dato, mira si se leyó la mitad de los bancos (también si no hay nada). */
export function tocaLeer(fuentes, { ahora = Date.now(), general = null } = {}) {
  const desde = Math.floor((ahora - CERO) / DIA) * DIA + CERO; // la última medianoche
  if (Date.parse(general)) return Date.parse(general) < desde;
  const lecturas = Object.values(fuentes ?? {}).map((f) => Date.parse(f?.ultimaLectura) || 0).sort((a, b) => a - b);
  if (!lecturas.length) return true;
  return lecturas[Math.floor(lecturas.length / 2)] < desde;
}

/** Los bancos que fallan hace días o que traen muchas menos promos que antes. */
export const conFallas = (fuentes) => Object.entries(fuentes ?? {}).filter(([, f]) => (f?.fallasSeguidas ?? 0) >= 3).map(([id, f]) => `${id}: ${f.fallasSeguidas} días seguidos (${f.error})`);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { fuentes, lecturaGeneral } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  if (process.argv.includes('--fallas')) {
    const malas = conFallas(fuentes);
    if (malas.length) { console.log(`::error::No se pudieron leer: ${malas.join('; ')}`); process.exit(1); }
  } else {
    const toca = tocaLeer(fuentes, { general: lecturaGeneral });
    console.log(toca ? 'Toca leer los bancos.' : 'Los bancos ya se leyeron hace poco.');
    process.exit(toca ? 0 : 1);
  }
}
