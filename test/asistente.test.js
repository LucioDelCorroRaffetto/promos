import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearAsistente, leerBancos, leerFecha, leerMonto } from '../src/asistente.js';

const HOY = '2026-12-24'; // jueves
const p = (id, entidad, comercio, x = {}) => ({ id: `${entidad}:${id}`, entidad, comercio, rubro: 'gastronomia', titulo: `${x.descuentoPct ?? ''}% de ahorro`, descuentoPct: null, cuotas: null, tope: null, dias: [], desde: null, hasta: '2026-12-31', medios: [], condiciones: '', url: `https://banco.test/${id}`, ...x });
const PROMOS = [
  p(1, 'galicia', 'Mcdonalds', { descuentoPct: 20, dias: [7], hasta: '2026-12-27', tope: { monto: 10000, frecuencia: 'Cliente' }, condiciones: 'Todos los domingo en los comercios adheridos.', locales: { a: 'galicia-mcdonalds', n: 8 } }),
  p(2, 'personalpay', "McDonald's", { descuentoPct: 30 }),
  p(3, 'bbva', 'Coto', { rubro: 'supermercados', descuentoPct: 25, tope: { monto: 5000, frecuencia: 'Semanal' } }),
  p(4, 'santander', 'Coto', { rubro: 'supermercados', descuentoPct: 15 }),
  p(5, 'macro', 'Coto', { rubro: 'supermercados', cuotas: 6 }),
  p(6, 'galicia', 'Pizza Piola', { descuentoPct: 25, locales: { a: 'galicia-piola', n: 1 } }),
  p(7, 'personalpay', 'Día', { rubro: 'supermercados', descuentoPct: 15 }),
  p(8, 'naranjax', 'Mio Teens', { rubro: 'indumentaria', descuentoPct: 30 }),
  p(10, 'galicia', 'Starbucks Coffee', { descuentoPct: 20 }),
  p(11, 'galicia', 'Havanna', { descuentoPct: 25 }),
  p(9, 'bbva', 'Coto', { rubro: 'supermercados', descuentoPct: 80, hasta: '2026-12-23' }),
];
const LOCALES = {
  'galicia-mcdonalds': [['Av. Corrientes 980', 'San Nicolas', 'Capital Federal', -34.6037, -58.3804], ['Av. Cabildo 2254', 'Belgrano', 'Capital Federal', -34.561, -58.456], ['Mitre 1', 'Quilmes', 'Buenos Aires', null, null], ['A 1', 'Rosario', 'Santa Fe', -32.9, -60.6], ['B 1', 'Pilar', 'Buenos Aires', -34.4, -58.9], ['C 1', 'Moron', 'Buenos Aires', -34.6, -58.6], ['D 1', 'Tigre', 'Buenos Aires', -34.4, -58.5], ['E 1', 'Lujan', 'Buenos Aires', -34.5, -59.1]],
  'galicia-piola': [['Libertad 1078', 'Recoleta', 'Capital Federal', -34.595, -58.383]],
};
const zonas = ['San Nicolas', 'Belgrano', 'Quilmes', 'Rosario', 'Recoleta', 'Capital Federal', 'CABA'];
const A = crearAsistente(PROMOS, zonas);
async function charla(frases, op = {}) {
  let ctx = null; let r;
  for (const f of frases) { r = await A.responder(f, ctx, { hoy: HOY, bancos: [], traerLocales: async (a) => LOCALES[a], ...op }); ctx = r.ctx; }
  return r;
}
const ids = (r) => r.promos.map((x) => x.id);

test('"quiero comer un mac": la promo, el día y los locales adheridos', async () => {
  const r = await charla(['quiero comer un mac'], { bancos: ['galicia'] });
  assert.match(r.texto, /Hoy no tenés promos en McDonald's.*domingo 27\/12.*8 locales adheridos/);
  assert.equal(r.promos[0].usarEl, '2026-12-27');
  assert.ok(r.locales.pedirZona);
  assert.equal(r.enlaces.length, 0); // el link del banco es lo último
});

test('locales: por barrio, por ubicación y en un barrio desconocido', async () => {
  const barrio = await charla(['un mac', 'en belgrano'], { bancos: ['galicia'] });
  assert.deepEqual(barrio.locales.lista.map((l) => l.dir), ['Av. Cabildo 2254']);
  const cerca = await charla(['un mac', 'cerca mío'], { bancos: ['galicia'], ubicacion: { lat: -34.6037, lon: -58.3816 } });
  assert.equal(cerca.locales.lista[0].dir, 'Av. Corrientes 980');
  assert.ok(cerca.locales.lista[0].km < 0.5);
  const raro = await charla(['un mac', 'narnia'], { bancos: ['galicia'] });
  assert.match(raro.texto, /No reconozco “narnia”/);
  assert.match((await charla(['mcdonalds en narnia'], { bancos: ['galicia'] })).texto, /No reconozco “narnia”/);
});

test('locales: "Belgrano" es el barrio, no la avenida; y los nombres de siempre', async () => {
  const traerLocales = async () => [['Av. Belgrano 1696', 'Monserrat', 'Capital Federal', 1, 1], ['Zabala 1837', 'Belgrano', 'Capital Federal', 1, 1], ['Florida 570', 'San Nicolas', 'Capital Federal', 1, 1], ['Calle 7', 'La Plata', 'Buenos Aires', 1, 1], ['Mitre 1, CABA', '', '', 1, 1]];
  const en = async (z) => (await charla(['un mac', z], { bancos: ['galicia'], traerLocales })).locales.lista.map((l) => l.dir);
  assert.deepEqual(await en('en belgrano'), ['Zabala 1837']);
  assert.deepEqual(await en('microcentro'), ['Florida 570']);
  for (const z of ['caba', 'en capital', 'y en capital federal?']) assert.equal((await en(z)).length, 4, z);
});

test('locales: si el banco de la mejor promo no los publica, muestra el que sí', async () => {
  const r = await charla(['un mac', '¿qué locales?']);
  assert.match(r.texto, /Los locales los publica Galicia/);
  assert.equal(r.promos[0].id, 'galicia:1');
});

test('locales: si nadie los publica lo dice y recién ahí da el link del banco', async () => {
  const r = await charla(['coto', '¿qué locales?']);
  assert.match(r.texto, /no publica una lista de locales/);
  assert.equal(r.enlaces.length, 1);
});

test('locales: si la lista no carga, no se rompe', async () => {
  const r = await charla(['un mac en belgrano'], { bancos: ['galicia'], traerLocales: async () => { throw new Error('sin red'); } });
  assert.match(r.texto, /No pude cargar la lista de locales/);
});

test('antojo en una zona: solo lugares con un local ahí', async () => {
  const r = await charla(['pizza en recoleta']);
  assert.deepEqual(ids(r), ['galicia:6']);
  assert.equal(r.locales.lista[0].comercio, 'Pizza Piola');
});

test('la charla sigue: día, banco, más, tope, vencimiento', async () => {
  assert.deepEqual(ids(await charla(['coto', 'y con santander?'])), ['santander:4']);
  assert.deepEqual(ids(await charla(['coto', 'sin bbva'])).includes('bbva:3'), false);
  assert.match((await charla(['un mac', 'y el domingo con galicia?', 'qué tope tiene?'])).texto, /\$10\.000/);
  assert.match((await charla(['coto', 'hasta cuando?'])).texto, /jueves 31\/12/);
  assert.match((await charla(['coto', 'la segunda, hasta cuando?'])).texto, /15%.*Santander/);
  assert.match((await charla(['coto', 'ver más'])).texto, /Esas son todas/);
  assert.equal((await charla(['coto', 'pasame el link'])).enlaces[0].url, 'https://banco.test/3');
  assert.equal((await charla(['coto', '¿qué hay de bueno hoy?'])).ctx.tema, null);
});

test('"tengo" y "no tengo" valen para toda la charla', async () => {
  assert.deepEqual(ids(await charla(['tengo santander', 'coto'])), ['santander:4']);
  assert.ok(!ids(await charla(['no tengo bbva', 'coto'])).includes('bbva:3'));
});

test('plata: calcula el ahorro con el tope', async () => {
  const r = await charla(['voy a gastar 50 lucas en coto con bbva']);
  assert.match(r.texto, /te ahorrás \*\*\$5\.000\*\* \(llegás al tope\)/);
  assert.match((await charla(['voy a gastar 50 mil en coto con santander'])).texto, /\$7\.500.*el banco no lo informa/);
});

test('errores de tipeo, el súper Día y promos vencidas', async () => {
  assert.ok(ids(await charla(['mcdonlads'])).includes('personalpay:2'));
  assert.deepEqual(ids(await charla(['un starbucks'])), ['galicia:10']);
  assert.equal(ids(await charla(['un café'])).length, 2);
  assert.deepEqual(ids(await charla(['qué hay en día?'])), ['personalpay:7']);
  assert.deepEqual(ids(await charla(['día, qué promos tiene?'])), ['personalpay:7']);
  assert.ok(!ids(await charla(['coto'])).includes('bbva:9'));
});

test('entradas raras: no inventa ni se rompe', async () => {
  for (const q of ['', '   ', '???', '😀', null, undefined, 'a'.repeat(5000), '(((', '\\b[', '<img src=x onerror=alert(1)>', 'cuál es la capital de Francia?', 'constructor', '__proto__']) {
    const r = await charla([q]);
    assert.equal(r.promos.length, 0, String(q).slice(0, 30));
    assert.ok(r.texto.length > 10);
    assert.doesNotMatch(r.texto, /<img/);
  }
  assert.match((await charla(['4509 9535 6623 3704'])).texto, /No me lo pases/);
  assert.doesNotMatch(JSON.stringify(await charla(['mi tarjeta es 4509953566233704'])), /4509/);
});

test('sin promos con ese banco, avisa y muestra otras', async () => {
  const r = await charla(['coto con icbc']);
  assert.match(r.texto, /No hay promos en Coto con ICBC\. Sí con otros medios/);
  assert.ok(r.promos.length);
  assert.match((await charla(['coto'], { bancos: ['icbc'] })).texto, /Con tus bancos no hay/);
});

test('leerFecha', () => {
  const casos = { hoy: HOY, 'mañana': '2026-12-25', 'pasado mañana': '2026-12-26', 'el finde': '2026-12-26', 'el jueves': HOY, 'los martes': '2026-12-29', '31/12': '2026-12-31', '5/1': '2027-01-05', 'el 3 de enero': '2027-01-03', 'el 28': '2026-12-28', 'a la mañana': '', coto: '', 'el 30 de febrero': 'mal', ayer: 'mal', '45/3': 'mal' };
  for (const [q, f] of Object.entries(casos)) assert.equal(leerFecha(q, HOY), f, q);
});

test('leerMonto', () => {
  const casos = { '50 lucas': 50000, '$50.000': 50000, '80 mil': 80000, '20k': 20000, '12 cuotas': null, 'el 28': null, '28/12': null, '25%': null, coto: null, '2 palos': 2e6 };
  for (const [q, n] of Object.entries(casos)) assert.equal(leerMonto(q), n, q);
});

test('leerBancos: distingue banco de comercio o lugar', () => {
  assert.deepEqual(leerBancos('coto con mercado pago').con, ['mercadopago']);
  assert.deepEqual(leerBancos('carrefour').con, []);
  assert.deepEqual(leerBancos('pizza en ciudad evita').con, []);
  assert.deepEqual(leerBancos('coto con banco provincia').con, ['provincia']);
  assert.deepEqual(leerBancos('cuenta dni').con, ['provincia']);
  assert.deepEqual(leerBancos('no tengo galicia').sin, ['galicia']);
  assert.deepEqual(leerBancos('de modo que coto').con, []);
});
