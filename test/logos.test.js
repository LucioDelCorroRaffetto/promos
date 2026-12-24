import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidatosDeLogo, asignador, tipoImagen } from '../src/logos.js';

const PD = 'https://assets.mobile.playdigital.com.ar/promotions_dynamics/publication-card/';
const NX = 'https://merchants-api-statics.naranjax.com/commerces/logos/';
const PP = 'https://beneficiosclub.personalpay.dev/partner/';
const P = (fuente, comercio, logo, rubro = 'gastronomia') => ({ id: `${fuente}:${comercio}`, fuente, entidad: fuente, comercio, rubro, ...(logo ? { meta: { logo } } : {}) });

test('logos: una marca conocida lo comparte entre bancos; las fotos de campaña no la representan', () => {
  const promos = [P('icbc', 'Coto', `${PD}1_verduras.jpg`), P('macro', 'COTO', `${PD}2_coto.jpg`), P('naranjax', 'Coto', `${NX}c.png`), P('galicia', 'Coto')];
  const c = candidatosDeLogo(promos);
  assert.deepEqual(c(promos[3]), [`${PD}2_coto.jpg`, `${NX}c.png`]);
  assert.equal(c(promos[0]).at(-1), `${PD}1_verduras.jpg`, 'la propia queda como última opción');
});

test('logos: un comercio desconocido no toma el de otro con el mismo nombre', () => {
  const promos = [P('naranjax', 'La Esquina', `${NX}e.png`), P('galicia', 'La Esquina'), P('personalpay', 'Cibeles', `${PP}c.png`, 'indumentaria'), P('galicia', 'Cibeles', null, 'indumentaria'), P('galicia', 'Cibeles', null, 'viajes')];
  const c = candidatosDeLogo(promos);
  assert.deepEqual(c(promos[0]), [`${NX}e.png`]);
  assert.deepEqual(c(promos[1]), []);
  assert.deepEqual(c(promos[3]), [`${PP}c.png`]);
  assert.deepEqual(c(promos[4]), []);
});

test('logos: solo sitios permitidos, y se usa el primero que esté bajado', () => {
  const promos = [P('x', 'Coto', 'https://otro.example/coto.png'), P('y', 'Coto', 'http://beneficiosclub.personalpay.dev/coto.png'), P('macro', 'Coto', `${PD}coto.jpg`), P('naranjax', 'Coto', `${NX}c.png`)];
  assert.ok(candidatosDeLogo(promos)(promos[0]).every((u) => u.startsWith(PD) || u.startsWith(NX)));
  assert.equal(asignador(promos, { archivos: { [`${NX}c.png`]: 'l-0000000000.png' } })(promos[0]), 'l-0000000000.png');
  assert.equal(asignador(promos, { archivos: {} })(promos[0]), undefined);
});

test('logos: el tipo se decide por el contenido', () => {
  assert.equal(tipoImagen(Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0])), 'png');
  assert.equal(tipoImagen(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(tipoImagen(Buffer.from('<svg onload="x()"></svg>')), null);
  assert.equal(tipoImagen(Buffer.from('<!DOCTYPE html>')), null);
});
