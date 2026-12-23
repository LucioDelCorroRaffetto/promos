#!/usr/bin/env node
// Actualiza data/promos.json leyendo las páginas oficiales de cada banco.
//   npm run actualizar            -> todo (BBVA tarda ~12 min por la pausa que pide su robots.txt)
//   npm run actualizar:rapido     -> unas pocas páginas por banco, para probar
//   node src/actualizar.js galicia -> solo una fuente
import * as bbva from './fuentes/bbva.js';
import * as galicia from './fuentes/galicia.js';
import * as santander from './fuentes/santander.js';
import * as provincia from './fuentes/provincia.js';
import * as nacion from './fuentes/nacion.js';
import { cargar, guardar, ARCHIVO } from './almacen.js';
import { sincronizar } from './sincronizar.js';
import { hoyAR } from './texto.js';

export const FUENTES = { bbva, galicia, santander, provincia, nacion };

const args = process.argv.slice(2);
const rapido = args.includes('--rapido');
const elegidas = args.filter((a) => !a.startsWith('--'));
const log = (...m) => console.log(...m);

async function main() {
  const datos = await cargar();
  const hoy = hoyAR();
  const ids = elegidas.length ? elegidas : Object.keys(FUENTES);
  log(`Actualizando ${ids.join(', ')} (${rapido ? 'modo rápido' : 'completo'}) -> ${ARCHIVO}`);

  for (const id of ids) {
    const fuente = FUENTES[id];
    if (!fuente) { log(`No conozco la fuente "${id}"`); continue; }
    const ahora = new Date().toISOString();
    const anteriores = new Map(datos.promos.filter((p) => p.fuente === id).map((p) => [p.id, p]));
    let leidas = null;
    let completa = false;
    let error = null;
    const t0 = Date.now();
    try {
      const r = await fuente.leer({
        anteriores,
        log,
        ...(rapido ? { maxPaginas: 2, maxDetalles: 40 } : {}),
      });
      leidas = r.promos;
      completa = r.completa;
    } catch (e) {
      error = e.message;
      log(`  ✗ ${id}: ${e.message} (se conservan las promos que ya había)`);
    }
    const { promos, cambios } = sincronizar(datos.promos, id, leidas, { hoy, ahora, completa });
    datos.promos = promos;
    datos.fuentes[id] = {
      ultimaLectura: ahora,
      ok: !error,
      error,
      completa,
      segundos: Math.round((Date.now() - t0) / 1000),
      cantidad: promos.filter((p) => p.fuente === id).length,
      cambios: {
        nuevas: cambios.nuevas.length,
        corregidas: cambios.corregidas.length,
        completadas: cambios.completadas.length,
        borradas: cambios.borradas.length,
        vencidas: cambios.vencidas.length,
      },
    };
    log(`  ${error ? '✗' : '✓'} ${id}: ${datos.fuentes[id].cantidad} promos · +${cambios.nuevas.length} nuevas · ~${cambios.corregidas.length} corregidas · *${cambios.completadas.length} completadas · -${cambios.borradas.length} borradas · -${cambios.vencidas.length} vencidas`);
    for (const c of cambios.corregidas.slice(0, 5)) log(`      corregida ${c.id}: ${c.campos.join(', ')}`);
    datos.actualizadoEl = ahora;
    await guardar(datos); // guardamos después de cada fuente por si se corta
  }
  log(`Listo. ${datos.promos.length} promos en total.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
