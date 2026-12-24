import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinoDe } from '../public/destinos.js';

const id = (t) => destinoDe(t)?.id ?? null;
test('destinos: el lugar de llegada, nunca el de salida', () => {
  assert.equal(id('Vuelos a Miami desde Córdoba'), 'miami');
  assert.equal(id('Buenos Aires - Madrid ida y vuelta'), 'madrid');
  assert.equal(id('Desde Buenos Aires, Madrid U$D 890'), 'madrid');
  assert.equal(id('¡Atención Córdoba! Hay vuelos a Madrid'), 'madrid');
  assert.equal(id('MADRID + LONDRES en cuotas'), 'madrid');
  assert.equal(id('Paquetes #PuntaCana'), 'puntacana');
});
test('destinos: ante la duda, ninguno', () => {
  for (const t of ['', null, 'Usá tus millas en vuelos', 'Feliz Natal', 'Asistencia al viajero', 'Promo hoteles, excepto Miami', 'Vuelos a Ibiza desde Barcelona', 'Vuelos a Río Gallegos', 'Salta la fila del aeropuerto']) assert.equal(id(t), null, String(t));
});
