#!/usr/bin/env node
// Crea el par de claves de los avisos y lo guarda directo en GitHub (necesita `gh` con la sesión iniciada).
// La privada no se muestra ni queda en la PC. Se corre UNA vez (ver AVISOS.md):
//   node scripts/claves-avisos.js --crear
// Repetirlo cambia las claves: cada dispositivo se vuelve a suscribir solo la próxima vez que abre la app.
import { execFileSync } from 'node:child_process';
import { createECDH } from 'node:crypto';

const REPO = 'luciodelcorroraffetto/promos';
const gh = (args, input) => execFileSync('gh', [...args, '--repo', REPO], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] });

if (!process.argv.includes('--crear')) {
  console.log('Crea VAPID_PRIVADA (secreto) y VAPID_PUBLICA (variable) en GitHub. Para hacerlo: node scripts/claves-avisos.js --crear');
} else {
  if (/^VAPID_PRIVADA\b/m.test(gh(['secret', 'list'])) && !process.argv.includes('--reemplazar')) {
    console.error('Ya hay claves. Para cambiarlas agregá --reemplazar.'); process.exit(1);
  }
  const ec = createECDH('prime256v1'); ec.generateKeys();
  // La privada, con sus ceros adelante si los tiene: siempre 32 bytes.
  const privada = Buffer.concat([Buffer.alloc(32), ec.getPrivateKey()]).subarray(-32);
  gh(['secret', 'set', 'VAPID_PRIVADA'], privada.toString('base64url'));
  gh(['variable', 'set', 'VAPID_PUBLICA'], ec.getPublicKey().toString('base64url'));
  console.log('Listo: claves guardadas en GitHub.');
}
