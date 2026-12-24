#!/usr/bin/env node
// Logos de los comercios. Los publican los propios bancos y billeteras junto con cada promo (meta.logo).
// Se bajan una sola vez y se sirven desde nuestra web: el navegador de quien entra no le pide nada a otros sitios.
//   node src/logos.js    -> baja los que falten a data/logos/ (con indice.json: url -> archivo)
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { marcaDe } from '../public/marcas.js';
import { cargar, ARCHIVO } from './almacen.js';
import { puntuar, candidatasPortada } from './portada-datos.js';
import { compacto } from './texto.js';
import { esperar } from './fuentes/http.js';

export const CARPETA = join(dirname(ARCHIVO), 'logos');
const INDICE = join(CARPETA, 'indice.json');
const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';
const MODO = 'assets.mobile.playdigital.com.ar'; // tarjetas cuadradas con el color de la marca
/** Únicos sitios de los que se bajan imágenes, del preferido al último. */
const SITIOS = [MODO, 'beneficiosclub.personalpay.dev', 'merchants-api-statics.naranjax.com', 'microfe.santander.com.ar'];
const MAX_LOGOS = 900;
const MAX_BYTES = 60_000;
const REINTENTO_DIAS = 7;

const sitio = (url) => { try { const u = new URL(url); return u.protocol === 'https:' ? SITIOS.indexOf(u.host) : -1; } catch { return -1; } };
const nombreArchivo = (url) => compacto(decodeURIComponent(url.split('/').pop().replace(/%(?![0-9a-f]{2})/gi, '')));

/**
 * Devuelve una función promo -> urls de logo posibles, de la mejor a la peor.
 * Un logo se comparte entre bancos solo si la marca es conocida, o si coinciden nombre y rubro en un
 * catálogo curado: "La Esquina" de una ciudad no es la de otra (por eso Naranja X no se comparte).
 */
export function candidatosDeLogo(promos) {
  const porMarca = new Map(); const porNombre = new Map();
  const sumar = (mapa, clave, url) => { const m = mapa.get(clave) ?? mapa.set(clave, new Map()).get(clave); m.set(url, (m.get(url) ?? 0) + 1); };
  for (const p of promos) {
    const url = p.meta?.logo; const s = sitio(url);
    if (s < 0) continue;
    const marca = marcaDe(p.comercio)?.texto;
    // Las de MODO a veces son fotos de campaña: para representar a la marca, el archivo la tiene que nombrar.
    if (marca) { if (SITIOS[s] !== MODO || nombreArchivo(url).includes(compacto(marca))) sumar(porMarca, marca, url); }
    else if (p.fuente !== 'naranjax') sumar(porNombre, `${compacto(p.comercio)}|${p.rubro}`, url);
  }
  const ordenar = (mapa) => { for (const [k, m] of mapa) mapa.set(k, [...m].sort((a, b) => sitio(a[0]) - sitio(b[0]) || b[1] - a[1]).slice(0, 4).map(([u]) => u)); };
  ordenar(porMarca); ordenar(porNombre);
  return (p) => {
    const propio = sitio(p.meta?.logo) >= 0 ? [p.meta.logo] : [];
    const marca = marcaDe(p.comercio)?.texto;
    const lista = marca ? [...(porMarca.get(marca) ?? []), ...propio] : [...propio, ...(porNombre.get(`${compacto(p.comercio)}|${p.rubro}`) ?? [])];
    return [...new Set(lista)];
  };
}

/** Función promo -> archivo de logo ya bajado (o undefined). */
export function asignador(promos, indice) {
  const candidatos = candidatosDeLogo(promos);
  return (p) => { for (const u of candidatos(p)) if (indice.archivos[u]) return indice.archivos[u]; return undefined; };
}

export async function cargarIndice() {
  try { return { archivos: {}, fallas: {}, ...JSON.parse(await readFile(INDICE, 'utf8')) }; } catch { return { archivos: {}, fallas: {} }; }
}

/** Tipo real de la imagen según sus primeros bytes (nada de SVG ni HTML disfrazado). */
export function tipoImagen(b) {
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return 'png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

async function bajar(url, indice) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'image/png,image/jpeg,image/webp' }, redirect: 'error', signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (Number(res.headers.get('content-length')) > MAX_BYTES) { await res.body?.cancel(); throw new Error('muy pesada'); }
    const b = Buffer.from(await res.arrayBuffer());
    const tipo = tipoImagen(b);
    if (!tipo || b.length > MAX_BYTES) throw new Error(tipo ? 'muy pesada' : 'no es una imagen');
    // "c-" ocupa toda la tapa (ya trae fondo); "l-" es un logo suelto que va sobre blanco.
    const archivo = `${new URL(url).host === MODO ? 'c' : 'l'}-${createHash('sha1').update(url).digest('hex').slice(0, 10)}.${tipo}`;
    await writeFile(join(CARPETA, archivo), b);
    indice.archivos[url] = archivo; delete indice.fallas[url];
  } catch (e) {
    indice.fallas[url] = { el: new Date().toISOString().slice(0, 10), error: e.message.slice(0, 80) };
  }
}

async function main() {
  const { promos } = await cargar();
  await mkdir(CARPETA, { recursive: true });
  const indice = await cargarIndice();
  const candidatos = candidatosDeLogo(promos);
  const bancos = new Map();
  for (const p of promos) { const c = compacto(p.comercio); (bancos.get(c) ?? bancos.set(c, new Set()).get(c)).add(p.entidad); }
  const enPortada = new Set(candidatasPortada(promos).map((p) => p.id));
  // Un renglón por juego de candidatos, primero lo que más se ve.
  const juegos = new Map();
  for (const p of promos) {
    const urls = candidatos(p); if (!urls.length) continue;
    const pts = puntuar(p, bancos.get(compacto(p.comercio)).size) + (enPortada.has(p.id) ? 1000 : 0);
    const j = juegos.get(urls[0]);
    if (!j || j.pts < pts) juegos.set(urls[0], { urls, pts });
  }
  const elegidos = [...juegos.values()].sort((a, b) => b.pts - a.pts).slice(0, MAX_LOGOS);
  const limite = new Date(Date.now() - REINTENTO_DIAS * 86_400_000).toISOString().slice(0, 10);
  const fallo = (u) => indice.fallas[u]?.el > limite;
  const antes = Object.keys(indice.archivos).length;
  const fin = Date.now() + 10 * 60_000;
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const faltan = new Set(elegidos.filter((j) => !j.urls.some((u) => indice.archivos[u])).map((j) => j.urls.find((u) => !fallo(u))).filter(Boolean));
    if (!faltan.size) break;
    // Una cola por sitio, de a un pedido por vez.
    await Promise.all(SITIOS.map(async (_, s) => {
      for (const u of faltan) if (sitio(u) === s && Date.now() < fin) { await bajar(u, indice); await esperar(150); }
    }));
  }
  // Limpieza: lo que ya no usa ninguna promo elegida.
  if (promos.length > 1000) {
    const enUso = new Set(elegidos.flatMap((j) => j.urls));
    for (const [u, f] of Object.entries(indice.archivos)) if (!enUso.has(u)) { delete indice.archivos[u]; await unlink(join(CARPETA, f)).catch(() => {}); }
    for (const u of Object.keys(indice.fallas)) if (!enUso.has(u)) delete indice.fallas[u];
  }
  await writeFile(INDICE, JSON.stringify(indice));
  console.log(`Logos: ${Object.keys(indice.archivos).length} (antes ${antes}), ${Object.keys(indice.fallas).length} que no se pudieron bajar, ${juegos.size} disponibles.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
