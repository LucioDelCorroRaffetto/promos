// Web Push sin dependencias: cifra el aviso para un dispositivo (RFC 8291) y firma el envío (VAPID, RFC 8292).
// El servicio de push (Google, Mozilla, Apple, Microsoft) reparte el aviso sin poder leerlo.
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';

const b64 = (b) => Buffer.from(b).toString('base64url');
const deB64 = (s) => Buffer.from(s, 'base64url');

/** Solo servicios de push conocidos: la dirección la carga cada persona y no puede apuntar a otro lado. Igual en public/avisos.js y en las reglas. */
export const DESTINO = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\/[A-Za-z0-9_.\/:%=?&~+-]+$/;

export const dispositivoValido = (d) => typeof d?.endpoint === 'string' && d.endpoint.length <= 1000 && DESTINO.test(d.endpoint)
  && /^[A-Za-z0-9_-]{87}$/.test(d.p256dh ?? '') && /^[A-Za-z0-9_-]{22}$/.test(d.auth ?? '');

/** Cuerpo cifrado (aes128gcm). `sal` y `privada` se pasan solo en los tests. */
export function cifrar(texto, { p256dh, auth }, { sal = randomBytes(16), privada } = {}) {
  const ec = createECDH('prime256v1');
  if (privada) ec.setPrivateKey(privada); else ec.generateKeys();
  const suya = deB64(p256dh); const mia = ec.getPublicKey();
  const secreto = ec.computeSecret(suya);
  const ikm = hkdfSync('sha256', secreto, deB64(auth), Buffer.concat([Buffer.from('WebPush: info\0'), suya, mia]), 32);
  const clave = Buffer.from(hkdfSync('sha256', ikm, sal, 'Content-Encoding: aes128gcm\0', 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, sal, 'Content-Encoding: nonce\0', 12));
  const c = createCipheriv('aes-128-gcm', clave, nonce);
  const datos = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const largo = Buffer.alloc(4); largo.writeUInt32BE(4096);
  return Buffer.concat([sal, largo, Buffer.from([mia.length]), mia, datos]);
}

/** Lee el par de claves VAPID (base64url) y comprueba que sean pareja. */
export function leerClaves(publica, privada) {
  const pub = deB64(publica ?? ''); const d = deB64(privada ?? '');
  if (pub.length !== 65 || pub[0] !== 4 || d.length !== 32) throw new Error('Claves VAPID incompletas');
  const ec = createECDH('prime256v1'); ec.setPrivateKey(d);
  if (!ec.getPublicKey().equals(pub)) throw new Error('Las claves VAPID no son pareja');
  return { publica: b64(pub), firma: createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)), d: b64(d) } }) };
}

/** Encabezado Authorization para un servicio de push. `contacto`: la web, nunca un mail (viaja a Google, Apple, etc.). */
export function autorizacion(endpoint, claves, contacto, ahora = Date.now()) {
  const parte = (o) => b64(JSON.stringify(o));
  const cuerpo = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({ aud: new URL(endpoint).origin, exp: Math.floor(ahora / 1000) + 12 * 3600, sub: contacto })}`;
  return `vapid t=${cuerpo}.${b64(sign('sha256', Buffer.from(cuerpo), { key: claves.firma, dsaEncoding: 'ieee-p1363' }))}, k=${claves.publica}`;
}

/** 'ok' | 'no-existe' (hay que borrarlo) | 'fallo'. Nunca devuelve ni muestra la dirección. */
export async function mandar(dispositivo, mensaje, { claves, contacto, ttl = 3600, pedir = fetch, esperar = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let cuerpo;
  try { cuerpo = cifrar(JSON.stringify(mensaje), dispositivo); } catch { return 'no-existe'; } // claves que no son de un navegador
  for (let intento = 0; ; intento++) {
    let estado = 0;
    try {
      const r = await pedir(dispositivo.endpoint, {
        method: 'POST', body: cuerpo, redirect: 'error', signal: AbortSignal.timeout(15_000),
        headers: { 'content-type': 'application/octet-stream', 'content-encoding': 'aes128gcm', ttl: String(ttl), urgency: 'normal', topic: 'hoy', authorization: autorizacion(dispositivo.endpoint, claves, contacto) },
      });
      estado = r.status; await r.body?.cancel?.();
    } catch { /* red: se reintenta */ }
    if (estado >= 200 && estado < 300) return 'ok';
    if (estado === 404 || estado === 410) return 'no-existe';
    if ((estado && estado !== 429 && estado < 500) || intento === 2) return 'fallo';
    await esperar(2000 * 3 ** intento);
  }
}
