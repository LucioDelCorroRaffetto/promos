// Guarda las promos en data/promos.json (sin base de datos: alcanza para miles de promos).
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { idEstable } from '../public/historial.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ARCHIVO = process.env.PROMOS_DATA ?? join(RAIZ, 'data', 'promos.json');

/** @returns {Promise<{actualizadoEl: string|null, fuentes: Record<string, any>, promos: any[]}>} */
export async function cargar(archivo = ARCHIVO) {
  try {
    const datos = JSON.parse(await readFile(archivo, 'utf8'));
    for (const p of datos.promos ?? []) p.id = idEstable(p); // códigos viejos de Naranja X
    return datos;
  } catch (e) {
    if (e.code === 'ENOENT') return { actualizadoEl: null, fuentes: {}, promos: [] };
    throw e;
  }
}

/** Escritura atómica: primero a un .tmp y después renombra, así nunca queda un JSON a medias. */
export async function guardar(datos, archivo = ARCHIVO) {
  await mkdir(dirname(archivo), { recursive: true });
  const tmp = `${archivo}.tmp`;
  await writeFile(tmp, JSON.stringify(datos, null, 1), 'utf8');
  await rename(tmp, archivo);
}
