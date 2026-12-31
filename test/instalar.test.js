import test from 'node:test';
import assert from 'node:assert/strict';
import { comoInstalar, crearInstalar, enDescanso } from '../public/instalar.js';

const ANDROID = 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15';

test('cómo instalar según el dispositivo', () => {
  const casos = [
    [{ ua: ANDROID, tactil: true, evento: true }, 'directo'], [{ ua: ANDROID, tactil: true }, null], // incógnito, o ya instalada
    [{ ua: ANDROID, tactil: true, evento: true, instalada: true }, null], [{ ua: IPHONE, tactil: true }, 'iphone'], [{ ua: IPHONE, instalada: true }, null],
    [{ ua: MAC, puntos: 5 }, 'iphone'], [{ ua: MAC, puntos: 0, evento: true }, null], // iPad que se presenta como Mac, y una Mac de verdad
    [{ ua: `${ANDROID} Instagram 300.0`, tactil: true }, 'otraApp'], [{ ua: `${IPHONE} [FBAN/FBIOS]` }, 'otraApp'],
    [{ ua: 'Windows NT 10.0 Chrome/143', evento: true }, null], [{}, null],
  ];
  for (const [d, r] of casos) assert.equal(comoInstalar(d), r, JSON.stringify(d));
});

test('si la cierran descansa un mes, y una fecha rota no la esconde', () => {
  const ahora = Date.UTC(2026, 11, 31); const dia = 86_400_000;
  assert.equal(enDescanso(ahora - 29 * dia, ahora), true);
  for (const x of [ahora - 31 * dia, ahora + dia, null, undefined, NaN, 'ayer']) assert.equal(enDescanso(x, ahora), false, String(x));
});

function armar({ ua = ANDROID, guardado = {}, sinGuardar = false, standalone = false } = {}) {
  const nodo = () => ({ hidden: true, innerHTML: '', oyentes: {}, addEventListener(t, f) { this.oyentes[t] = f; } });
  const caja = nodo(); const enlace = nodo(); const mensajes = []; const oyentes = {};
  const ventana = {
    navigator: { userAgent: ua, maxTouchPoints: 5 }, scrollTo() {}, addEventListener: (t, f) => { oyentes[t] = f; },
    matchMedia: (q) => ({ matches: q.includes('coarse') || (standalone && q.includes('standalone')) }),
    localStorage: { getItem: (k) => { if (sinGuardar) throw new Error('bloqueado'); return guardado[k] ?? null; }, setItem: (k, v) => { if (sinGuardar) throw new Error('bloqueado'); guardado[k] = v; } },
  };
  crearInstalar({ caja, enlace, icono: () => '', avisar: (t) => mensajes.push(t), ventana });
  const tocar = (que) => caja.oyentes.click({ target: { closest: (s) => (s === que ? {} : null) } });
  const ofrecer = (outcome, prompt = async () => {}) => { const e = { frenado: false, preventDefault() { this.frenado = true; }, prompt, userChoice: Promise.resolve({ outcome }) }; oyentes.beforeinstallprompt(e); return e; };
  return { caja, enlace, mensajes, oyentes, guardado, tocar, ofrecer };
}

test('Android: aparece cuando el navegador lo permite, instala, y si dice que no descansa', async () => {
  const t = armar();
  assert.equal(t.caja.hidden, true); assert.equal(t.enlace.hidden, true);
  assert.equal(t.ofrecer('dismissed').frenado, true);
  assert.equal(t.caja.hidden, false); assert.match(t.caja.innerHTML, /data-instalar/);
  await t.tocar('[data-instalar]');
  assert.equal(t.caja.hidden, true); assert.ok(Number(t.guardado['promos.instalar']) > 0);
  t.ofrecer('accepted'); // el navegador vuelve a ofrecerla: queda solo el enlace del pie
  assert.equal(t.caja.hidden, true); assert.equal(t.enlace.hidden, false);
  t.oyentes.appinstalled();
  assert.equal(t.enlace.hidden, true); assert.equal(t.mensajes.length, 1);
});

test('si el cartel del navegador falla o no se puede guardar, no se rompe', async () => {
  const t = armar({ sinGuardar: true });
  t.ofrecer('x', async () => { throw new Error('ya usado'); });
  await t.tocar('[data-instalar]');
  assert.equal(t.mensajes.length, 1); assert.equal(t.caja.hidden, true);
});

test('iPhone: muestra los pasos sin botón; cerrada, el pie los vuelve a mostrar; instalada, nada', () => {
  const t = armar({ ua: IPHONE });
  assert.match(t.caja.innerHTML, /Agregar a inicio/); assert.doesNotMatch(t.caja.innerHTML, /data-instalar/);
  t.tocar('[data-cerrar]'); assert.equal(t.caja.hidden, true);
  t.enlace.oyentes.click(); assert.equal(t.caja.hidden, false);
  assert.equal(armar({ ua: IPHONE, standalone: true }).caja.hidden, true);
});
