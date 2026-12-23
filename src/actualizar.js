#!/usr/bin/env node
// Actualiza data/promos.json leyendo las páginas oficiales de cada banco. Pensado para correr
// solo todos los días (tarea programada) sin que nadie lo mire:
//   - un candado evita dos corridas a la vez;
//   - antes de tocar nada guarda un respaldo (data/promos.respaldo.json);
//   - relee el archivo antes de guardar cada fuente, así no pisa cambios de otra corrida;
//   - si una fuente trae muchas menos promos que antes, no borra (ver sincronizar.js);
//   - con --log <archivo> escribe el log ahí y lo rota cuando pasa de 1 MB.
//
//   npm run actualizar               -> todo (~45 min la primera vez, por las pausas)
//   npm run actualizar:rapido        -> unas pocas páginas por banco, para probar
//   node src/actualizar.js galicia   -> solo una fuente
import { appendFileSync, statSync, renameSync, copyFileSync, existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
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
const iLog = args.indexOf('--log');
const archivoLog = iLog >= 0 ? args[iLog + 1] : null;
const elegidas = args.filter((a, i) => !a.startsWith('--') && !(iLog >= 0 && i === iLog + 1));
const CANDADO = `${ARCHIVO}.lock`;
const RESPALDO = ARCHIVO.replace(/\.json$/, '.respaldo.json');

if (archivoLog) {
  try {
    if (statSync(archivoLog).size > 1_000_000) renameSync(archivoLog, `${archivoLog}.1`);
  } catch { /* no existe todavía */ }
}

function log(...m) {
  const linea = m.join(' ');
  console.log(linea);
  if (archivoLog) appendFileSync(archivoLog, `${new Date().toISOString().slice(0, 19)} ${linea}\n`);
}

const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** Toma el candado; si otra corrida viva lo tiene, devuelve false. */
function tomarCandado() {
  if (existsSync(CANDADO)) {
    try {
      const { pid, desde } = JSON.parse(readFileSync(CANDADO, 'utf8'));
      const horas = (Date.now() - Date.parse(desde)) / 3_600_000;
      if (vivo(pid) && horas < 4) return false;
      log(`Candado viejo de la corrida ${pid} (${horas.toFixed(1)} h); lo tomo.`);
    } catch { /* candado roto: lo pisamos */ }
  }
  writeFileSync(CANDADO, JSON.stringify({ pid: process.pid, desde: new Date().toISOString() }));
  return true;
}

async function main() {
  if (!tomarCandado()) {
    log('Ya hay otra actualización corriendo; salgo sin hacer nada.');
    return;
  }
  try {
    if (existsSync(ARCHIVO)) copyFileSync(ARCHIVO, RESPALDO);
    const ids = elegidas.length ? elegidas : Object.keys(FUENTES);
    log(`Actualizando ${ids.join(', ')} (${rapido ? 'modo rápido' : 'completo'}) -> ${ARCHIVO}`);
    for (const id of ids) {
      if (!FUENTES[id]) { log(`No conozco la fuente "${id}"`); continue; }
      await actualizarFuente(id);
    }
    const final = await cargar();
    log(`Listo. ${final.promos.length} promos en total.`);
  } finally {
    try { unlinkSync(CANDADO); } catch { /* ya no estaba */ }
  }
}

async function actualizarFuente(id) {
  const ahora = new Date().toISOString();
  const previo = await cargar();
  const anteriores = new Map(previo.promos.filter((p) => p.fuente === id).map((p) => [p.id, p]));
  let leidas = null;
  let completa = false;
  let error = null;
  const t0 = Date.now();
  try {
    const r = await FUENTES[id].leer({ anteriores, log, ...(rapido ? { maxPaginas: 2, maxDetalles: 40 } : {}) });
    leidas = r.promos;
    completa = r.completa;
  } catch (e) {
    error = e.message;
    log(`  ✗ ${id}: ${e.message} (se conservan las promos que ya había)`);
  }

  // Releemos justo antes de guardar: la lectura pudo tardar media hora.
  const datos = await cargar();
  const { promos, cambios } = sincronizar(datos.promos, id, leidas, { hoy: hoyAR(), ahora, completa });
  const anterior = datos.fuentes[id] ?? {};
  const fallasSeguidas = error ? (anterior.fallasSeguidas ?? 0) + 1 : 0;
  datos.promos = promos;
  datos.fuentes[id] = {
    ultimaLectura: ahora,
    ultimaLecturaOk: error ? anterior.ultimaLecturaOk ?? null : ahora,
    ok: !error,
    error,
    fallasSeguidas,
    sospechosa: cambios.sospechosa,
    completa: completa && !cambios.sospechosa,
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
  datos.actualizadoEl = ahora;
  await guardar(datos);

  const f = datos.fuentes[id];
  log(`  ${error ? '✗' : '✓'} ${id}: ${f.cantidad} promos · +${f.cambios.nuevas} nuevas · ~${f.cambios.corregidas} corregidas · *${f.cambios.completadas} completadas · -${f.cambios.borradas} borradas · -${f.cambios.vencidas} vencidas`);
  if (cambios.sospechosa) log(`  ⚠ ${id}: trajo ${leidas.length} promos contra ${anteriores.size} que había. Puede que el banco haya cambiado su página: no borré nada.`);
  if (fallasSeguidas >= 3) log(`  ⚠ ${id}: falló ${fallasSeguidas} días seguidos. Seguramente cambió la página del banco y hay que arreglar src/fuentes/${id}.js.`);
  for (const c of cambios.corregidas.slice(0, 5)) log(`      corregida ${c.id}: ${c.campos.join(', ')}`);
}

main().catch((e) => {
  log(`Error inesperado: ${e.stack ?? e}`);
  process.exit(1);
});
