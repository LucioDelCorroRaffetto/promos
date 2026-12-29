#!/usr/bin/env node
// Algunos bancos solo atienden desde Argentina, y la nube de GitHub está en el exterior. Esos se leen desde una PC
// en Argentina, con el mismo lector que se identifica como siempre, y la nube toma lo leído en su próxima corrida.
//   npm run desde-pc           -> lee los que la nube marcó como "solo desde Argentina" y los sube a la rama "desde-pc"
//   npm run desde-pc -- --ver  -> los lee pero no sube nada
// Solo para bloqueos por país: si un banco nos rechaza por otro motivo, no se insiste por acá.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { esPorPais } from './diagnostico.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const HORA = 3_600_000;
export const CARPETA = join(RAIZ, 'data', 'desde-pc');

/** Los bancos que la nube no puede leer porque solo atienden desde Argentina. */
export const soloArgentina = (fuentes) => Object.entries(fuentes ?? {})
  .filter(([, f]) => f?.pais || (f?.ok === false && esPorPais(f.diagnostico?.texto))).map(([id]) => id);

/** ¿Sirve lo que dejó la PC? Tiene que ser de ese banco, más nuevo que la última lectura buena y no venir del futuro. */
export function entregaValida(e, id, ultimaOk, ahora = Date.now()) {
  const t = Date.parse(e?.leidaEl);
  return !!e && e.id === id && Array.isArray(e.promos) && e.promos.length > 0 && e.promos.every((p) => p?.fuente === id && p.id)
    && t > (Date.parse(ultimaOk) || 0) && t <= ahora + HORA;
}

/** Con una lectura buena de hace menos de un día y medio, no hace falta que la nube insista. */
export const alDiaPorPC = (f, ahora = Date.now()) => !!f?.pais && !!f.ok && ahora - (Date.parse(f.ultimaLecturaOk) || 0) < 36 * HORA;

/** Lo que dejó la PC para la nube: { patagonia: { id, leidaEl, completa, promos } }. Un archivo roto se ignora. */
export function cargarEntregas(carpeta = CARPETA) {
  const out = {};
  let archivos = [];
  try { archivos = readdirSync(carpeta); } catch { /* no dejó nada */ }
  for (const a of archivos.filter((x) => x.endsWith('.json.gz'))) {
    try {
      const e = JSON.parse(gunzipSync(readFileSync(join(carpeta, a))));
      if (e?.id) out[e.id] = e;
    } catch { /* roto */ }
  }
  return out;
}

const git = (args, op = {}) => execFileSync('git', args, { cwd: RAIZ, maxBuffer: 1 << 28, windowsHide: true, timeout: 120_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, ...op });

function log(m) {
  console.log(m);
  appendFileSync(join(RAIZ, 'desde-pc.log'), `${new Date().toLocaleString('sv-SE')} ${m}\n`);
}

async function main() {
  const { FUENTES } = await import('./fuentes/index.js');
  git(['fetch', '-q', '--depth=1', 'origin', '+refs/heads/datos:refs/remotes/origin/datos']);
  const datos = JSON.parse(gunzipSync(git(['show', 'origin/datos:promos.json.gz'])));
  const ids = soloArgentina(datos.fuentes).filter((id) => FUENTES[id]);
  if (!ids.length) { log('Ningún banco necesita leerse desde esta PC.'); return; }
  const tmp = mkdtempSync(join(tmpdir(), 'promos-pc-'));
  try {
    let listos = 0;
    for (const id of ids) {
      try {
        const anteriores = new Map(datos.promos.filter((p) => p.fuente === id).map((p) => [p.id, p]));
        const { promos, completa } = await FUENTES[id].leer({ anteriores, log: () => {} });
        if (!promos.length) throw new Error('no trajo ninguna promo');
        writeFileSync(join(tmp, `${id}.json.gz`), gzipSync(JSON.stringify({ id, leidaEl: new Date().toISOString(), completa, promos })));
        listos++;
        log(`✓ ${id}: ${promos.length} promos leídas desde esta PC`);
      } catch (e) { log(`✗ ${id}: ${e.message}`); process.exitCode = 1; }
    }
    if (!listos || process.argv.includes('--ver')) return;
    // Rama aparte, con un solo commit que se reemplaza: solo la escribe este programa.
    const autor = ['-c', `user.name=${git(['config', 'user.name']).toString().trim()}`, '-c', `user.email=${git(['config', 'user.email']).toString().trim()}`];
    const url = git(['remote', 'get-url', 'origin']).toString().trim();
    git(['init', '-q', '-b', 'desde-pc'], { cwd: tmp });
    git(['add', '.'], { cwd: tmp });
    git([...autor, 'commit', '-q', '-m', 'Bancos leídos desde Argentina'], { cwd: tmp });
    git(['push', '-q', '-f', url, 'desde-pc'], { cwd: tmp });
    log('Subido: la nube lo toma en su próxima corrida.');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { log(`Error: ${e.message}`); process.exit(1); });
}
