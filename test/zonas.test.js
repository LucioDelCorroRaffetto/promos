import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aproximar, armarCercanos, armarLugares, buscarLugares, enArgentina, lugarDe, promosCerca, sanear } from '../src/zonas.js';

const almagro = (n, lat, lon) => [`Calle ${n}`, 'Almagro', 'Capital Federal', lat, lon];
const listas = () => new Map([
  ['galicia-coto', [['Gallo 250 250', 'Almagro', 'Capital Federal', -34.60512, -58.41433], ['Monroe 3284', 'Belgrano', 'Capital Federal', -34.56212, -58.46543], ['Mitre 1', 'Quilmes', 'Buenos Aires', -34.72031, -58.25432]]],
  ['galicia-cafe', [['Medrano 10', 'Almagro', 'Capital Federal', -34.60733, -58.42011], ['Corrientes 4000', 'Almagro', 'Capital Federal', -34.60321, -58.42022], ['Perdida 1', 'Almagro', 'Capital Federal', -31.41123, -64.18234]]],
  ['galicia-relleno', ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'].map((c) => [`${c} 5`, 'Mendoza', 'Mendoza', -32.88, -68.87])],
  ['galicia-repetido', ['Uno', 'Dos', 'Tres', 'Cuatro'].map((c) => [`${c} 5`, 'Rosario', 'Santa Fe', -32.94123, -60.65432])],
  ['ciudad-1', [['Av. Medrano 594, C1179AAJ Cdad. Autónoma de Buenos Aires', '', '', -34.60612, -58.42111]]],
]);
const lim = sanear(listas()); const lugares = armarLugares(lim); const cercanos = armarCercanos(lim);
const nombres = (t) => buscarLugares(t, lugares).map((l) => l[0]);

test('saca coordenadas de relleno, repetidas y lejos de su barrio, sin perder la dirección', () => {
  assert.equal(lim.get('galicia-coto')[0][0], 'Gallo 250');
  assert.deepEqual(lim.get('galicia-cafe')[2], ['Perdida 1', 'Almagro', 'Capital Federal', null, null]);
  assert.ok(lim.get('galicia-relleno').every((x) => x[3] === null) && lim.get('galicia-repetido').every((x) => x[3] === null));
  assert.deepEqual(cercanos.claves, ['galicia-coto', 'galicia-cafe', 'ciudad-1']);
  assert.equal(cercanos.locales.at(-1)[3], 'Av. Medrano 594, CABA');
  assert.equal(listas().get('galicia-coto')[0][0], 'Gallo 250 250');
});

test('de una dirección toma el barrio, no la calle', () => {
  assert.deepEqual(nombres('Av. Belgrano 1234, Almagro'), ['Almagro']);
  assert.deepEqual(nombres('Belgrano 1500'), []);
  assert.deepEqual(nombres('belgrano 1500, quilmes'), ['Quilmes']);
  assert.deepEqual(nombres('alma'), ['Almagro']);
  assert.deepEqual(nombres('CABA'), []);
  for (const raro of ['', null, undefined, '(((', '.*', '<img src=x>', 'x'.repeat(9999), ',,,']) assert.deepEqual(nombres(raro), []);
});

test('lo que se guarda es una zona de 1 km y tiene que estar en Argentina', () => {
  assert.deepEqual(aproximar({ lat: -34.60733, lon: -58.42011 }), { lat: -34.61, lon: -58.42 });
  assert.equal(enArgentina({ lat: 40.4, lon: -3.7 }), false); assert.equal(enArgentina(null), false); assert.equal(enArgentina({ lat: NaN, lon: 1 }), false);
  assert.equal(lugarDe({ lat: -34.606, lon: -58.42 }, lugares)[0], 'Almagro'); assert.equal(lugarDe({ lat: -49, lon: -70 }, lugares), null);
});

const p = (id, entidad, comercio, a, x = {}) => ({ id, entidad, comercio, rubro: 'gastronomia', titulo: 'x', descuentoPct: 20, cuotas: null, tope: null, dias: [], desde: null, hasta: null, medios: [], locales: { a, n: 1 }, ...x });
const PROMOS = [
  p('1', 'galicia', 'Coto', 'galicia-coto', { rubro: 'supermercados' }), p('2', 'galicia', 'Café', 'galicia-cafe', { descuentoPct: 30 }), p('3', 'ciudad', 'Dietética', 'ciudad-1'),
  p('4', 'galicia', 'Coto', 'galicia-coto', { descuentoPct: 10 }), p('5', 'galicia', 'Otro día', 'galicia-cafe', { dias: [3] }), p('6', 'galicia', 'Vencida', 'galicia-cafe', { hasta: '2026-12-01' }), p('7', 'bbva', 'Sin locales', 'x', { locales: undefined }),
];
const cerca = (op) => promosCerca(PROMOS, cercanos, { punto: { lat: -34.61, lon: -58.42 }, fecha: '2026-12-28', ...op });

test('promos cerca: ese día, tus bancos, tus gustos y un comercio una sola vez', () => {
  assert.deepEqual(cerca().promos.map((x) => x.comercio).sort(), ['Café', 'Coto', 'Dietética']);
  assert.equal(cerca({ gustos: ['supermercados'] }).promos[0].comercio, 'Coto');
  assert.deepEqual(cerca({ bancos: ['ciudad'] }).promos.map((x) => x.comercio), ['Dietética']);
  assert.deepEqual(cerca({ bancos: ['bbva'] }).promos, []);
  assert.ok(cerca().promos.every((x) => x.cerca.km < 3 && x.cerca.dir));
  for (const punto of [null, {}, { lat: NaN, lon: 0 }, { lat: 40, lon: -3 }, { lat: -49, lon: -70 }]) assert.deepEqual(cerca({ punto }).promos, []);
});
