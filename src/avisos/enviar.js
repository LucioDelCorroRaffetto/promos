#!/usr/bin/env node
// Arma y manda los avisos del día. Lo corre .github/workflows/actualizar.yml después de publicar la web.
//   node src/avisos/enviar.js --prueba               muestra los avisos de personas inventadas. No se conecta a nada.
//   node src/avisos/enviar.js --prueba personas.json ídem, con [{ "bancos": [...], "resumen": true, "favoritos": true, "comercios": [...], "rubros": [...] }]
//   node src/avisos/enviar.js --simular              lee las suscripciones reales y cuenta; no manda ni escribe nada.
//   node src/avisos/enviar.js                        manda.
// Los logs de GitHub son públicos: fuera de --prueba solo se muestran cantidades.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { cargar } from '../almacen.js';
import { hoyAR } from '../texto.js';
import { abrirBase, pedirPermiso } from './base.js';
import { armarAviso, prepararDia, validarBancos, validarPreferencias } from './elegir.js';
import { dispositivoValido, leerClaves, mandar } from './push.js';

const PROYECTO = 'promos-a1038';
const WEB = 'https://luciodelcorroraffetto.github.io/promos/';
export const DESDE = 8; export const HASTA = 21; // de noche no se molesta a nadie
const MAX_DISPOSITIVOS = 5;

export const horaAR = (ahora = new Date()) => (ahora.getUTCHours() + 21) % 24; // Argentina es UTC-3 todo el año
/** Segundos que el aviso espera si el celu está apagado: hasta las 22 de hoy. */
export const segundosHastaLaNoche = (ahora = new Date()) => Math.max(600, (22 - horaAR(ahora)) * 3600 - ahora.getUTCMinutes() * 60);

/**
 * Primero anota "hoy ya está" y recién después manda: si la corrida se repite o se corta, nadie recibe dos veces.
 * @param {{promos: any[], hoy: string, base: any, enviar: (disp: any, mensaje: any) => Promise<string>, simular?: boolean}} op
 */
export async function correr({ promos, hoy, base, enviar, simular = false }) {
  const c = { personas: 0, yaAvisadas: 0, sinNada: 0, avisadas: 0, enviados: 0, fallidos: 0, dadosDeBaja: 0, errores: 0 };
  const todas = await base.suscripciones();
  c.personas = todas.length;
  const faltan = todas.filter((s) => s.datos.enviado?.fecha !== hoy);
  c.yaAvisadas = todas.length - faltan.length;
  if (!faltan.length) return c;
  const perfiles = await base.perfiles(faltan.map((s) => s.uid));
  const dia = prepararDia(promos, hoy);
  for (const s of faltan) {
    try {
      const dispositivos = (Array.isArray(s.datos.dispositivos) ? s.datos.dispositivos : []).filter(dispositivoValido).slice(-MAX_DISPOSITIVOS);
      const aviso = dispositivos.length ? armarAviso(dia, { preferencias: validarPreferencias(s.datos), bancos: validarBancos(perfiles.get(s.uid)), claves: s.datos.enviado?.claves }) : null;
      if (!aviso) { c.sinNada++; continue; }
      if (simular) { c.avisadas++; c.enviados += dispositivos.length; continue; }
      if (!await base.guardar(s.uid, s.version, { enviado: { fecha: hoy, claves: aviso.claves } })) { c.yaAvisadas++; continue; } // cambió recién: queda para la próxima corrida
      c.avisadas++;
      const r = await Promise.all(dispositivos.map((d) => enviar(d, aviso.mensaje)));
      c.enviados += r.filter((x) => x === 'ok').length;
      c.fallidos += r.filter((x) => x === 'fallo').length;
      const muertos = new Set(dispositivos.filter((_, i) => r[i] === 'no-existe').map((d) => d.endpoint));
      if (muertos.size) c.dadosDeBaja += await darDeBaja(base, s.uid, muertos);
    } catch (e) {
      if ([401, 403, 429].includes(e.estado)) throw e; // sin permiso o sin cupo: no sigue con el resto
      c.errores++;
    }
  }
  return c;
}

/** Saca los dispositivos que ya no existen. Si no queda ninguno, se borra todo lo de esa persona. */
async function darDeBaja(base, uid, muertos) {
  for (let i = 0; i < 3; i++) {
    const s = await base.leer(uid);
    if (!s) return 0;
    const quedan = (s.datos.dispositivos ?? []).filter((d) => !muertos.has(d.endpoint));
    const menos = (s.datos.dispositivos ?? []).length - quedan.length;
    if (!menos) return 0;
    if (await (quedan.length ? base.guardar(uid, s.version, { dispositivos: quedan }) : base.borrar(uid, s.version))) return menos;
  }
  return 0;
}

const EJEMPLOS = [
  { bancos: ['galicia', 'modo'], resumen: true },
  { bancos: ['bbva', 'santander', 'naranjax'], favoritos: true, comercios: ['coto', 'farmacity'], rubros: ['combustible'] },
  { bancos: ['nacion'], resumen: true, favoritos: true, comercios: ['jumbo'], rubros: ['gastronomia'] },
  { bancos: ['montemar'], favoritos: true, comercios: ['no existe'] },
];

async function principal(args) {
  const hoy = hoyAR();
  const { promos, actualizadoEl } = await cargar();
  if (args.includes('--prueba')) {
    const archivo = args.find((a) => a.endsWith('.json'));
    const personas = archivo ? JSON.parse(await readFile(archivo, 'utf8')) : EJEMPLOS;
    const dia = prepararDia(promos, hoy);
    for (const p of personas) {
      const a = armarAviso(dia, { preferencias: validarPreferencias(p), bancos: validarBancos(p), claves: p.claves });
      console.log(`\n${JSON.stringify(p)}\n${a ? `${a.mensaje.titulo}\n${a.mensaje.texto}` : '(hoy no se le manda nada)'}`);
    }
    return console.log('\nPrueba: no se mandó nada.');
  }
  const simular = args.includes('--simular');
  if (!simular && (horaAR() < DESDE || horaAR() >= HASTA)) return console.log(`Fuera de horario (${DESDE} a ${HASTA}): los avisos salen en una corrida de más tarde.`);
  if (!(Date.now() - Date.parse(actualizadoEl) < 36 * 3_600_000)) return console.log('Las promos no están al día: hoy no se avisa.');
  const claves = leerClaves(process.env.VAPID_PUBLICA, process.env.VAPID_PRIVADA);
  const base = abrirBase({ proyecto: PROYECTO, permiso: await pedirPermiso({ proveedor: process.env.GCP_PROVEEDOR }) });
  const c = await correr({ promos, hoy, base, simular, enviar: (d, m) => mandar(d, m, { claves, contacto: WEB, ttl: segundosHastaLaNoche() }) });
  console.log(`${simular ? 'Simulacro, no se mandó nada. ' : ''}${Object.entries(c).map(([k, n]) => `${k}: ${n}`).join(', ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Solo el mensaje propio: nunca el error completo, que puede traer direcciones.
  principal(process.argv.slice(2)).catch((e) => { console.error(`::error::Avisos: ${e.estado || /^[\w ,:.-]+$/u.test(e.message) ? e.message : 'falló'}`); process.exitCode = 1; });
}
