#!/usr/bin/env node
// Servidor local: la web en http://localhost:4321 y una API JSON para Mandarin u otros.
//   GET /api/promos?q=mcdonalds&bancos=galicia,bbva&fecha=2026-12-23&rubro=gastronomia&hoy=1&mios=1
//   GET /api/consulta?q=mcdonalds&bancos=galicia   -> { texto: "Hoy miércoles tenés..." }
//   GET /api/catalogos                              -> bancos, rubros y estado de las fuentes
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargar, ARCHIVO } from './almacen.js';
import { asignador, cargarIndice, CARPETA } from './logos.js';
import { buscar, resumen } from './consulta.js';
import { portada } from './portada.js';
import { comerciosQueCoinciden, paginaComercio } from './comercio.js';
import { COMPRAS, semana } from './semana.js';
import { requisitos } from './requisitos.js';
import { leerCondiciones } from '../public/topes.js';
import { tarjetaQuePide } from './tarjetas.js';
import { validarTarjetas } from '../public/tarjetas.js';
import { candidatasPortada } from './portada-datos.js';
import { ENTIDADES, RUBROS } from './modelo.js';
import { hoyAR } from './texto.js';
import { FUENTES } from './fuentes/index.js';

const PUERTO = Number(process.env.PORT ?? 4321);
const HOST = process.env.HOST ?? '127.0.0.1';
const PUBLICO = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TIPOS = { '.webmanifest': 'application/manifest+json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

// Relee el JSON solo si cambió (la actualización lo reescribe mientras el server corre).
let cache = { mtime: 0, datos: { promos: [], fuentes: {} } };
async function datos() {
  try {
    const { mtimeMs } = await stat(ARCHIVO);
    if (mtimeMs !== cache.mtime) { const d = await cargar(); const logoDe = asignador(d.promos, await cargarIndice()); for (const p of d.promos) { p.logo = logoDe(p); const pide = requisitos(p); if (pide.length) p.requisitos = pide; p.tarjeta = tarjetaQuePide(p); Object.assign(p, leerCondiciones(p)); } cache = { mtime: mtimeMs, datos: d, portada: candidatasPortada(d.promos) }; }
  } catch { /* todavía no hay datos */ }
  return cache.datos;
}

function opciones(u) {
  const p = u.searchParams;
  let tarjetas = null;
  try { tarjetas = validarTarjetas(JSON.parse(p.get('tarjetas'))); } catch { /* vino mal: como si no hubiera detalle */ }
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(p.get('fecha') ?? '') && !Number.isNaN(Date.parse(p.get('fecha'))) ? p.get('fecha') : undefined;
  return {
    q: (p.get('q') ?? '').slice(0, 100),
    fecha,
    bancos: (p.get('bancos') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    tarjetas,
    rubro: p.get('rubro') || undefined,
    soloHoy: p.get('hoy') === '1',
    soloMios: p.get('mios') === '1',
    limite: Math.max(1, Math.min(Number(p.get('limite')) || 200, 1000)),
  };
}

// Sin CORS a propósito: otras páginas web no pueden leer esta API desde el navegador.
// (Mandarin no es un navegador: le pega igual por HTTP.)
const CABECERAS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
};

function json(res, cuerpo, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(cuerpo));
}

const servidor = createServer(async (req, res) => {
  for (const [k, v] of Object.entries(CABECERAS)) res.setHeader(k, v);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  try {
    const u = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
    if (u.pathname === '/api/promos') { const { promos } = await datos(); const op = opciones(u); return json(res, { ...buscar(promos, op), comercios: comerciosQueCoinciden(promos, op) }); }
    if (u.pathname === '/api/comercio') return json(res, paginaComercio((await datos()).promos, { ...opciones(u), comercio: (u.searchParams.get('nombre') ?? '').slice(0, 200) }));
    if (u.pathname === '/api/portada') {
      await datos();
      const op = opciones(u);
      return json(res, portada(cache.portada ?? [], { fecha: op.fecha ?? hoyAR(), bancos: op.bancos, tarjetas: op.tarjetas }));
    }
    if (u.pathname === '/api/semana') {
      await datos();
      const montos = Object.fromEntries(COMPRAS.map((c) => [c.id, Number(u.searchParams.get(c.id)) || 0]));
      const preferidos = (u.searchParams.get('dias') ?? '').split(',').map(Number).filter((n) => n >= 1 && n <= 7);
      return json(res, semana(cache.portada ?? [], { bancos: opciones(u).bancos, tarjetas: opciones(u).tarjetas, montos, preferidos }));
    }
    if (u.pathname === '/api/consulta') {
      const op = opciones(u);
      const { promos } = await datos();
      const r = buscar(promos, { ...op, limite: 50 });
      return json(res, { texto: resumen(promos, op, r), ...r, resultados: r.resultados.slice(0, 5) });
    }
    if (u.pathname === '/api/catalogos') {
      const d = await datos();
      const conPromos = new Set(d.promos.map((p) => p.entidad));
      return json(res, { entidades: ENTIDADES.map((e) => ({ ...e, fuente: e.id in FUENTES || conPromos.has(e.id) })), rubros: RUBROS.map(({ claves, ...r }) => r), fuentes: d.fuentes, actualizadoEl: d.actualizadoEl ?? null, total: d.promos.length });
    }
    if (u.pathname === '/api/ofertas') {
      const texto = await readFile(join(dirname(ARCHIVO), 'ofertas.json'), 'utf8').catch(() => '{"ofertas":[]}');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(texto);
    }
    if (u.pathname.startsWith('/api/')) return json(res, { error: 'no existe' }, 404);

    const [, carpeta, logo] = /^\/(logos|fotos)\/([clo]-[0-9a-f]{10}\.(?:png|jpg|webp))$/.exec(u.pathname) ?? [];
    if (logo) {
      const imagen = await readFile(join(CARPETA, '..', carpeta, logo)).catch(() => null);
      res.writeHead(imagen ? 200 : 404, { 'Content-Type': TIPOS[extname(logo)] });
      return res.end(imagen ?? undefined);
    }

    // Archivos estáticos
    const ruta = normalize(join(PUBLICO, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)));
    if (!ruta.startsWith(PUBLICO + sep)) { res.writeHead(403); return res.end(); }
    const contenido = await readFile(ruta).catch(() => null);
    if (!contenido) { res.writeHead(404); return res.end('No encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[extname(ruta)] ?? 'application/octet-stream' });
    res.end(contenido);
  } catch (e) {
    console.error(e);
    json(res, { error: 'error interno' }, 500);
  }
});

servidor.listen(PUERTO, HOST, () => {
  console.log(`Promos en http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PUERTO}`);
  // Con HOST=0.0.0.0 (npm run start:red) se puede abrir desde el celu en la misma wifi.
  if (HOST === '0.0.0.0') {
    for (const ips of Object.values(networkInterfaces())) for (const i of ips ?? []) {
      if (i.family === 'IPv4' && !i.internal) console.log(`  desde el celu (misma wifi): http://${i.address}:${PUERTO}`);
    }
  }
});
