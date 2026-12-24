#!/usr/bin/env node
// Servidor local: la web en http://localhost:4321 y una API JSON para Mandarin u otros.
//   GET /api/promos?q=mcdonalds&bancos=galicia,bbva&fecha=2026-12-23&rubro=gastronomia&hoy=1&mios=1
//   GET /api/consulta?q=mcdonalds&bancos=galicia   -> { texto: "Hoy miércoles tenés..." }
//   GET /api/catalogos                              -> bancos, rubros y estado de las fuentes
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargar, ARCHIVO } from './almacen.js';
import { buscar, resumen } from './consulta.js';
import { ENTIDADES, RUBROS } from './modelo.js';
import { FUENTES } from './fuentes/index.js';

const PUERTO = Number(process.env.PORT ?? 4321);
const HOST = process.env.HOST ?? '127.0.0.1';
const PUBLICO = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TIPOS = { '.webmanifest': 'application/manifest+json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

// Relee el JSON solo si cambió (la actualización lo reescribe mientras el server corre).
let cache = { mtime: 0, datos: { promos: [], fuentes: {} } };
async function datos() {
  try {
    const { mtimeMs } = await stat(ARCHIVO);
    if (mtimeMs !== cache.mtime) cache = { mtime: mtimeMs, datos: await cargar() };
  } catch { /* todavía no hay datos */ }
  return cache.datos;
}

function opciones(u) {
  const p = u.searchParams;
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(p.get('fecha') ?? '') ? p.get('fecha') : undefined;
  return {
    q: (p.get('q') ?? '').slice(0, 100),
    fecha,
    bancos: (p.get('bancos') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    rubro: p.get('rubro') || undefined,
    soloHoy: p.get('hoy') === '1',
    soloMios: p.get('mios') === '1',
    limite: Math.min(Number(p.get('limite')) || 200, 1000),
  };
}

function json(res, cuerpo, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(cuerpo));
}

const servidor = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
    if (u.pathname === '/api/promos') return json(res, buscar((await datos()).promos, opciones(u)));
    if (u.pathname === '/api/consulta') {
      const op = opciones(u);
      const { promos } = await datos();
      const r = buscar(promos, { ...op, limite: 50 });
      return json(res, { texto: resumen(promos, op, r), ...r, resultados: r.resultados.slice(0, 5) });
    }
    if (u.pathname === '/api/catalogos') {
      const d = await datos();
      return json(res, { entidades: ENTIDADES.map((e) => ({ ...e, fuente: e.id in FUENTES })), rubros: RUBROS.map(({ claves, ...r }) => r), fuentes: d.fuentes, actualizadoEl: d.actualizadoEl ?? null, total: d.promos.length });
    }
    if (u.pathname === '/api/ofertas') {
      const texto = await readFile(join(dirname(ARCHIVO), 'ofertas.json'), 'utf8').catch(() => '{"ofertas":[]}');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
      return res.end(texto);
    }
    if (u.pathname.startsWith('/api/')) return json(res, { error: 'no existe' }, 404);

    // Archivos estáticos
    const ruta = normalize(join(PUBLICO, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)));
    if (!ruta.startsWith(PUBLICO)) { res.writeHead(403); return res.end(); }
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
