#!/usr/bin/env node
// Locales adheridos: en qué direcciones vale cada promo, cuando el banco lo publica.
//   Galicia: un pedido por marca (en la misma marca, todas las promos tienen los mismos locales).
//   Ciudad: vienen en el detalle de cada promo (meta.locales, ver fuentes/ciudad.js).
// Los de Galicia se guardan en data/locales.json y se completan de a poco en cada corrida.
//   node src/locales.js [--max 400]
import { readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cargar, ARCHIVO } from './almacen.js';
import { getJSON, esperar } from './fuentes/http.js';
import { compacto, hoyAR, normalizar } from './texto.js';

export const ARCHIVO_LOCALES = join(dirname(ARCHIVO), 'locales.json');
const BASE = 'https://loyalty.bff.bancogalicia.com.ar/api/portal/personalizacion/v1/locales/marca';
const DIAS_REPASO = 30;
const FALLAS_MAX = 5; // seguidas: el banco no quiere o no anda, se sigue mañana

/** Nombre del archivo publicado con los locales de una promo; null si no corresponde. */
export function claveLocales(p) {
  if (p.entidad === 'ciudad') return p.meta?.locales?.length ? `ciudad-${p.id.split(':')[1].replace(/\W/g, '')}` : null;
  // En los shoppings cada promo vale en negocios distintos: no se puede compartir la lista.
  if (p.fuente !== 'galicia' || /shopping/i.test(p.comercio ?? '')) return null;
  const c = compacto(p.comercio).replace(/&/g, 'y').slice(0, 60);
  return c ? `galicia-${c}` : null;
}

const MENORES = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y']);
const prolijo = (s = '') => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
  .replace(/[\p{L}\d]+/gu, (w, i) => (i && MENORES.has(w) ? w : w[0].toUpperCase() + w.slice(1)))
  .replace(/^(Avda|Av|Avenida)\.? /, 'Av. ');
const coord = (n) => (Number.isFinite(n) && n !== 0 ? Math.round(n * 1e5) / 1e5 : null);

/** Local de Galicia -> [dirección, localidad, provincia, lat, lon] */
export function convertirLocal(x) {
  const calle = prolijo(x.calle);
  if (!calle) return null;
  const lat = coord(x.latitud); const lon = coord(x.longitud);
  const ok = lat !== null && lon !== null;
  return [Number(x.numero) > 1 ? `${calle} ${x.numero}` : calle, prolijo(x.localidad), prolijo(x.provincia), ok ? lat : null, ok ? lon : null];
}

export const sinRepetir = (l) => [...new Map(l.filter(Boolean).map((x) => [normalizar(x.slice(0, 3).join(' ')), x])).values()];

/** Qué marcas pedir: primero las que faltan, después las más viejas. */
export function planLocales(promos, previo = {}, hoy = hoyAR()) {
  const porClave = new Map();
  for (const p of promos) {
    const k = p.fuente === 'galicia' && (!p.hasta || p.hasta >= hoy) ? claveLocales(p) : null;
    if (k && !porClave.has(k)) porClave.set(k, p.id.split(':')[1]);
  }
  const edad = (k) => (previo[k] ? (Date.parse(hoy) - Date.parse(previo[k].el)) / 86_400_000 : Infinity);
  const cola = [...porClave].filter(([k]) => edad(k) >= DIAS_REPASO).sort((a, b) => (edad(b[0]) === edad(a[0]) ? 0 : edad(b[0]) - edad(a[0])));
  return { porClave, cola };
}

export async function leerLocales({ promos, previo = {}, max = 400, hoy = hoyAR(), log = () => {}, pedir = getJSON, pausa = () => esperar(1000) }) {
  const { porClave, cola } = planLocales(promos, previo, hoy);
  // Las marcas que ya no tienen promos se olvidan.
  const out = Object.fromEntries(Object.entries(previo).filter(([k]) => porClave.has(k)));
  let seguidas = 0; let hechas = 0;
  for (const [k, id] of cola.slice(0, max)) {
    await pausa();
    try {
      const j = await pedir(`${BASE}/${id}?latitud=0&longitud=0&page=1&pageSize=1000`, { reintentos: 0 });
      if (!Array.isArray(j?.data?.list)) throw new Error('respuesta rara');
      out[k] = { el: hoy, l: sinRepetir(j.data.list.map(convertirLocal)) };
      seguidas = 0; hechas++;
    } catch (e) {
      log(`  locales: ${k}: ${e.message}`);
      if (++seguidas >= FALLAS_MAX) { log('  locales: demasiadas fallas seguidas, sigo en la próxima corrida'); break; }
    }
  }
  log(`  locales: ${hechas} marcas leídas, ${cola.length - hechas} pendientes, ${Object.values(out).reduce((n, x) => n + x.l.length, 0)} direcciones`);
  return out;
}

export const cargarLocales = (archivo = ARCHIVO_LOCALES) => readFile(archivo, 'utf8').then(JSON.parse).catch(() => ({}));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--max');
  const { promos } = await cargar();
  const locales = await leerLocales({ promos, previo: await cargarLocales(), max: i > 0 ? Number(process.argv[i + 1]) || 400 : 400, log: console.log });
  await writeFile(`${ARCHIVO_LOCALES}.tmp`, JSON.stringify(locales));
  await rename(`${ARCHIVO_LOCALES}.tmp`, ARCHIVO_LOCALES);
}
