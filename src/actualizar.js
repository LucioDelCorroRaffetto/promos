#!/usr/bin/env node
// Actualiza data/promos.json leyendo las páginas oficiales de cada banco. Pensado para correr
// solo todos los días (tarea programada) sin que nadie lo mire:
//   - un candado evita dos corridas a la vez;
//   - antes de tocar nada guarda un respaldo (data/promos.respaldo.json);
//   - relee el archivo antes de guardar cada fuente, así no pisa cambios de otra corrida;
//   - si una fuente trae muchas menos promos que antes, no borra (ver sincronizar.js);
//   - si un banco falla (un corte de su página), lo vuelve a leer al final, hasta dos veces;
//   - con --log <archivo> escribe el log ahí y lo rota cuando pasa de 1 MB.
//
//   npm run actualizar               -> todo (~45 min la primera vez, por las pausas)
//   npm run actualizar:rapido        -> unas pocas páginas por banco, para probar
//   node src/actualizar.js galicia   -> solo una fuente
//   node src/actualizar.js --livianas -> los bancos que se leen en segundos (varias veces por día, ver horarios.js)
import { pathToFileURL } from 'node:url';
import { appendFileSync, statSync, renameSync, copyFileSync, existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { FUENTES } from './fuentes/index.js';
import { cargar, guardar, ARCHIVO } from './almacen.js';
import { sincronizar } from './sincronizar.js';
import { anotar, texto as textoHorarios } from './horarios.js';
import { hoyAR } from './texto.js';
import { esperar } from './fuentes/http.js';
import { diagnosticar, espiar } from './diagnostico.js';
import { alDiaPorPC, cargarEntregas, entregaValida, soloArgentina } from './desde-pc.js';

const args = process.argv.slice(2);
const rapido = args.includes('--rapido');
const livianas = args.includes('--livianas');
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
  if (archivoLog) appendFileSync(archivoLog, `${new Date().toLocaleString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' })} ${linea}\n`);
}

const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** Toma el candado; si otra corrida viva lo tiene, devuelve false. */
function tomarCandado() {
  if (existsSync(CANDADO)) {
    try {
      const { pid, desde } = JSON.parse(readFileSync(CANDADO, 'utf8'));
      const horas = (Date.now() - Date.parse(desde)) / 3_600_000;
      if (vivo(pid) && horas < 5) return false;
      log(`Candado viejo de la corrida ${pid} (${horas.toFixed(1)} h); lo tomo.`);
    } catch { /* candado roto: lo pisamos */ }
  }
  writeFileSync(CANDADO, JSON.stringify({ pid: process.pid, desde: new Date().toISOString() }));
  return true;
}

/** Espera antes de cada vuelta de reintentos: 2 minutos y después 10. */
const ESPERAS = [2 * 60_000, 10 * 60_000];

/**
 * Lee todas las fuentes y, al final, vuelve a intentar las que fallaron.
 * @param {(id: string, reintento: boolean) => Promise<boolean>} leer devuelve false si falló
 * @returns {Promise<string[]>} las que siguieron fallando
 */
export async function leerConReintentos(ids, leer, { esperas = ESPERAS, pausa = esperar, avisar = () => {} } = {}) {
  let fallaron = [];
  for (const id of ids) if (!(await leer(id, false))) fallaron.push(id);
  for (const ms of esperas) {
    if (!fallaron.length) break;
    avisar(`Fallaron: ${fallaron.join(', ')}. Los vuelvo a leer en ${Math.round(ms / 60_000)} min.`);
    await pausa(ms);
    const siguen = [];
    for (const id of fallaron) if (!(await leer(id, true))) siguen.push(id);
    fallaron = siguen;
  }
  return fallaron;
}

/**
 * Los bancos que se pueden releer varias veces por día sin cargarlos: la última lectura completa anduvo y tardó
 * hasta 10 segundos. Nación queda afuera: ya informa la hora de cada promo.
 */
export const fuentesLivianas = (fuentes) => Object.entries(fuentes ?? {})
  .filter(([id, f]) => id !== 'nacion' && f?.ok && f.completa && f.segundos <= 10).map(([id]) => id);

/**
 * Los que fallaron en su última lectura: se vuelven a probar en cada corrida del día, no recién al siguiente.
 * Los lentos también (BBVA tarda 15 minutos), hasta media hora; van al final, los más rápidos primero.
 */
export const fuentesPendientes = (fuentes) => Object.entries(fuentes ?? {})
  .filter(([, f]) => f?.ok === false && !f.pais && (f.segundosOk ?? 0) <= 1800)
  .sort(([, a], [, b]) => (a.segundosOk ?? 0) - (b.segundosOk ?? 0)).map(([id]) => id);

/** Cuenta días con fallas, no intentos: varias fallas el mismo día suman una. */
export function sumarFalla(anterior, ahora) {
  const mismoDia = anterior?.ok === false && anterior.ultimaLectura && hoyAR(new Date(anterior.ultimaLectura)) === hoyAR(new Date(ahora));
  return (anterior?.fallasSeguidas ?? 0) + (mismoDia ? 0 : 1);
}

const espia = espiar(globalThis.fetch);
let entregas = {}; // lo que se leyó desde una PC en Argentina

async function main() {
  globalThis.fetch = espia.fetch;
  if (!tomarCandado()) {
    log('Ya hay otra actualización corriendo; salgo sin hacer nada.');
    return;
  }
  try {
    if (existsSync(ARCHIVO)) copyFileSync(ARCHIVO, RESPALDO);
    const inicio = new Date().toISOString();
    entregas = cargarEntregas();
    const ids = elegidas.length ? elegidas : livianas ? await cargar().then(({ fuentes }) => [...new Set([...fuentesLivianas(fuentes), ...fuentesPendientes(fuentes), ...soloArgentina(fuentes).filter((id) => entregaValida(entregas[id], id, fuentes[id].ultimaLecturaOk))])]) : Object.keys(FUENTES);
    log(`Actualizando ${ids.join(', ')} (${rapido ? 'modo rápido' : livianas ? 'las livianas y las que habían fallado' : 'completo'}) -> ${ARCHIVO}`);
    for (const id of ids) if (!FUENTES[id]) log(`No conozco la fuente "${id}"`);
    const siguen = await leerConReintentos(ids.filter((id) => FUENTES[id]), actualizarFuente, { avisar: log, ...(rapido || livianas ? { esperas: [] } : {}) });
    if (siguen.length) log(`No se pudieron leer hoy: ${siguen.join(', ')}. Quedan sus promos anteriores.`);
    const final = await cargar();
    if (!elegidas.length && !livianas && !rapido) { final.lecturaGeneral = inicio; await guardar(final); }
    log(textoHorarios(final.fuentes, final.promos));
    log(`Listo. ${final.promos.length} promos en total.`);
  } finally {
    try { unlinkSync(CANDADO); } catch { /* ya no estaba */ }
  }
}

async function actualizarFuente(id, reintento = false) {
  const ahora = new Date().toISOString();
  const previo = await cargar();
  const estado = previo.fuentes[id];
  const entrega = entregaValida(entregas[id], id, estado?.ultimaLecturaOk) ? entregas[id] : null;
  if (!entrega && alDiaPorPC(estado)) {
    log(`  · ${id}: solo atiende desde Argentina; sigue al día con lo leído desde la PC`);
    return true;
  }
  const anteriores = new Map(previo.promos.filter((p) => p.fuente === id).map((p) => [p.id, p]));
  let leidas = null;
  let completa = false;
  let error = null;
  let diagnostico = null;
  espia.olvidar();
  const t0 = Date.now();
  try {
    if (entrega) log(`  ${id}: uso lo leído desde la PC (${entrega.leidaEl})`);
    const r = entrega ?? await FUENTES[id].leer({ anteriores, log, ...(rapido ? { maxPaginas: 2, maxDetalles: 40 } : {}) });
    leidas = r.promos;
    completa = r.completa;
  } catch (e) {
    error = e.message;
    diagnostico = diagnosticar(e.message, espia.ultima());
    log(`  ✗ ${id}: ${e.message} (se conservan las promos que ya había)`);
    log(`      por qué: ${diagnostico.texto}`);
  }

  // Releemos justo antes de guardar: la lectura pudo tardar media hora.
  const datos = await cargar();
  const { promos, cambios } = sincronizar(datos.promos, id, leidas, { hoy: hoyAR(), ahora, completa });
  const anterior = datos.fuentes[id] ?? {};
  // Si el reintento también falla (aunque haya pasado la medianoche), no suma otra.
  const fallasSeguidas = error ? (reintento ? anterior.fallasSeguidas ?? 1 : sumarFalla(anterior, ahora)) : 0;
  datos.promos = promos;
  datos.fuentes[id] = {
    ultimaLectura: ahora,
    ultimaLecturaOk: error ? anterior.ultimaLecturaOk ?? null : entrega?.leidaEl ?? ahora,
    ok: !error,
    error,
    ...(diagnostico ? { diagnostico } : {}),
    // Si la nube logra leerlo directo, el banco levantó el límite y se borra la marca.
    ...(entrega || diagnostico?.tipo === 'pais' || (error && anterior.pais) ? { pais: true } : {}),
    fallasSeguidas,
    sospechosa: cambios.sospechosa,
    completa: completa && !cambios.sospechosa,
    segundos: Math.round((Date.now() - t0) / 1000),
    segundosOk: error ? anterior.segundosOk ?? (anterior.ok ? anterior.segundos : undefined) : Math.round((Date.now() - t0) / 1000),
    cantidad: promos.filter((p) => p.fuente === id).length,
    cambios: {
      nuevas: cambios.nuevas.length,
      corregidas: cambios.corregidas.length,
      completadas: cambios.completadas.length,
      borradas: cambios.borradas.length,
      vencidas: cambios.vencidas.length,
    },
    apariciones: error || rapido ? anterior.apariciones ?? [] : anotar(anterior.apariciones, { antes: anterior.ultimaLecturaOk, ahora, nuevas: cambios.nuevas.length, sospechosa: cambios.sospechosa }),
  };
  datos.actualizadoEl = ahora;
  await guardar(datos);

  const f = datos.fuentes[id];
  log(`  ${error ? '✗' : '✓'} ${id}: ${f.cantidad} promos · +${f.cambios.nuevas} nuevas · ~${f.cambios.corregidas} corregidas · *${f.cambios.completadas} completadas · -${f.cambios.borradas} borradas · -${f.cambios.vencidas} vencidas`);
  if (cambios.sospechosa) log(`  ⚠ ${id}: trajo ${leidas.length} promos contra ${anteriores.size} que había. Puede que el banco haya cambiado su página: no borré nada.`);
  if (fallasSeguidas >= 3) log(`  ⚠ ${id}: falló ${fallasSeguidas} días seguidos. ${diagnostico?.tipo === 'pais' ? 'Hace falta leerlo desde una PC en Argentina (npm run desde-pc).' : `Motivo: ${diagnostico?.texto}. Lector: src/fuentes/${id}.js.`}`);
  for (const c of cambios.corregidas.slice(0, 5)) log(`      corregida ${c.id}: ${c.campos.join(', ')}`);
  if (diagnostico?.tipo === 'pais') log(`      ${id} no se reintenta desde la nube: hay que correr "npm run desde-pc" en una PC en Argentina`);
  return !error || diagnostico?.tipo === 'pais';
}

// Solo corre si se ejecuta directo (node src/actualizar.js), no si alguien lo importa.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    log(`Error inesperado: ${e.stack ?? e}`);
    process.exit(1);
  });
}
