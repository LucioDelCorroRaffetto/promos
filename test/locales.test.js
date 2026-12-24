import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claveLocales, convertirLocal, leerLocales, planLocales, sinRepetir } from '../src/locales.js';
import { leerLocales as localesCiudad } from '../src/fuentes/ciudad.js';
import { requisitos } from '../src/requisitos.js';

const g = (id, comercio, hasta = '2026-12-31') => ({ id: `galicia:${id}`, fuente: 'galicia', entidad: 'galicia', comercio, hasta });
const crudo = { calle: 'AVDA CORRIENTES', numero: 980, localidad: 'SAN NICOLAS', provincia: 'CAPITAL FEDERAL', latitud: -34.603752, longitud: -58.380452 };

test('convertirLocal: prolijo, sin coordenadas falsas ni números de relleno', () => {
  assert.deepEqual(convertirLocal(crudo), ['Av. Corrientes 980', 'San Nicolas', 'Capital Federal', -34.60375, -58.38045]);
  assert.deepEqual(convertirLocal({ ...crudo, numero: 1, latitud: 0, longitud: 0 }), ['Av. Corrientes', 'San Nicolas', 'Capital Federal', null, null]);
  assert.equal(convertirLocal({ ...crudo, calle: null }), null);
  assert.equal(sinRepetir([convertirLocal(crudo), convertirLocal(crudo), null]).length, 1);
});

test('claveLocales: por marca, sin shoppings; nombre de archivo seguro', () => {
  assert.equal(claveLocales(g(1, "McDonald's")), 'galicia-mcdonalds');
  assert.equal(claveLocales(g(1, 'Alto Avellaneda Shopping')), null);
  assert.equal(claveLocales(g(1, '../../H&M')), 'galicia-hym');
  assert.equal(claveLocales({ ...g(1, 'Coto'), fuente: 'macro', entidad: 'macro' }), null);
});

test('planLocales: una vez por marca, solo vigentes, las viejas se repasan', () => {
  const promos = [g(1, 'A1'), g(2, 'A1'), g(3, 'B1'), g(4, 'C1', '2026-12-01'), g(5, 'D1')];
  const previo = { 'galicia-b1': { el: '2026-12-20', l: [] }, 'galicia-d1': { el: '2026-11-01', l: [] } };
  assert.deepEqual(planLocales(promos, previo, '2026-12-24').cola.map(([k]) => k), ['galicia-a1', 'galicia-d1']);
});

test('leerLocales: guarda, olvida marcas sin promos y frena si el banco rechaza', async () => {
  const previo = { 'galicia-vieja': { el: '2026-12-20', l: [] } };
  const ok = await leerLocales({ promos: [g(1, 'Uno')], previo, hoy: '2026-12-24', pausa: async () => {}, pedir: async () => ({ data: { list: [crudo] } }) });
  assert.deepEqual(Object.keys(ok), ['galicia-uno']);
  let n = 0;
  const promos = Array.from({ length: 20 }, (_, i) => g(i, `Marca ${i}`));
  const mal = await leerLocales({ promos, previo: { 'galicia-marca3': { el: '2026-01-01', l: [['x']] } }, hoy: '2026-12-24', pausa: async () => {}, pedir: async () => { n++; throw new Error('403'); } });
  assert.equal(n, 5);
  assert.deepEqual(mal['galicia-marca3'].l, [['x']]); // lo que había no se pierde
});

test('Ciudad: direcciones del detalle', () => {
  assert.deepEqual(localesCiudad({ sucursales_cercanas: [{ direccion: 'Balbastro 1901, CABA, Argentina', latitud: -34.6, longitud: -58.4 }, { direccion: '' }] }), [['Balbastro 1901, CABA', '', '', -34.6, -58.4]]);
  assert.deepEqual(localesCiudad({}), []);
});

test('requisitos: "eligiendo tus Tarjetas Éminent." es solo para esas', () => {
  assert.match(requisitos({ titulo: '25% de ahorro', condiciones: 'Pagando sin contacto, eligiendo tus Tarjetas Éminent. Tope $15.000.' })[0].texto, /Eminent/);
  assert.deepEqual(requisitos({ titulo: '20%', condiciones: 'Eligiendo tus Tarjetas Éminent o tus Tarjetas Galicia.' }), []);
});
