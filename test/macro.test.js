import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, leerDias, fechaAR, info } from '../src/fuentes/macro.js';

// Recortes reales de rewards-handler.playdigital.com.ar/slots (banco Macro, dic-2026), sin imágenes.
const fila = (...t) => t.map((text) => ({ text }));
const changomas = {
  id: '75119b04-f9cc-4f28-9881-8d7943a4adce',
  content: { row: fila('ChangoMás', '20% de reintegro', null, null, '25000', 'Bancos adheridos') },
  trigger_type: 'payment_promotion',
  payment_flow: 'instore,online,instore_nfc',
  start_date: '2026-11-01T03:00:00.000Z', stop_date: '2027-01-01T02:59:59.999Z',
  days_of_week: 'L', title: '20% en ChangoMás',
  search_tags: 'changomas,masonline,20%,reintegro,supermercado,super,lunes,SEG_GPS',
  promo_id: '6113e472-d532-4e74-8034-f69f81560e95', where: '',
  categories_whitelist: { categories: [{ map_category: 1, sub_categories: [34, 43] }] },
  debit_list: ['cabal', 'maestro', 'master', 'visa'],
  credit_list: ['american_express', 'cabal', 'master', 'visa'],
};
const ypf = {
  content: { row: fila('YPF', '30% de reintegro Nivel 1', null, null, '15000', 'Macro Selecta') },
  trigger_type: 'payment_promotion', payment_flow: 'instore,instore_nfc',
  start_date: '2026-10-01T03:00:00.000Z', stop_date: '2027-04-01T02:59:59.999Z',
  days_of_week: 'X', title: 'YPF Nivel 1', search_tags: 'SEG_N1,macro selecta,ypf',
  promo_id: 'bf09d23c-78dd-47cf-8650-8e5b219069c6', where: 'YPF',
  categories_whitelist: { categories: [{ map_category: 5, sub_categories: [] }] },
  debit_list: [], credit_list: ['visa'],
};
const cinemark = {
  content: { row: fila('Comercio adherido', 'Regalá Cine', null, null, '0', 'Bancos adheridos') },
  trigger_type: 'installments', payment_flow: 'online',
  start_date: '2026-10-08T03:00:00.000Z', stop_date: '2027-01-01T02:59:59.999Z',
  days_of_week: 'LMXJVSD', title: 'Cinemark con MODO', search_tags: 'cinermark,cines,entretenimiento',
  promo_id: 'f1f776ec-42a8-48c2-8a21-89850f27a1b6', where: 'Comercio adherido',
  categories_whitelist: { categories: [{ map_category: 14, sub_categories: [58] }] },
  debit_list: [], credit_list: ['american_express', 'master', 'visa'],
};
const cuotas = { ...cinemark, content: { row: fila('Fravega', 'Hasta 18 cuotas sin interés ', null, null, '0', 'Macro') }, title: 'Fravega 18 cuotas', categories_whitelist: { categories: [{ map_category: 10 }] } };

test('macro: info', () => {
  assert.equal(info.id, 'macro');
  assert.equal(info.entidad, 'macro');
  assert.ok(info.pausaMs >= 1000);
});

test('macro: días y fechas', () => {
  assert.deepEqual(leerDias('L'), [1]);
  assert.deepEqual(leerDias('VS'), [5, 6]);
  assert.deepEqual(leerDias('LMJVSDX'), []);
  assert.deepEqual(leerDias(''), []);
  assert.equal(fechaAR('2027-01-01T02:59:59.999Z'), '2026-12-31');
  assert.equal(fechaAR('2026-11-01T03:00:00.000Z'), '2026-11-01');
  assert.equal(fechaAR(null), null);
});

test('macro: promo de supermercado con tope', () => {
  const p = convertir(changomas);
  assert.equal(p.id, 'macro:6113e472-d532-4e74-8034-f69f81560e95');
  assert.equal(p.entidad, 'macro');
  assert.equal(p.fuente, 'macro');
  assert.equal(p.comercio, 'ChangoMás');
  assert.equal(p.rubro, 'supermercados');
  assert.equal(p.descuentoPct, 20);
  assert.equal(p.cuotas, null);
  assert.deepEqual(p.tope, { monto: 25000, frecuencia: null });
  assert.deepEqual(p.dias, [1]);
  assert.equal(p.desde, '2026-11-01');
  assert.equal(p.hasta, '2026-12-31');
  assert.deepEqual(p.medios, ['qr-modo', 'nfc', 'online', 'credito', 'debito', 'visa', 'mastercard', 'amex', 'cabal']);
  assert.equal(p.url, 'https://www.macro.com.ar/beneficios/Detalle?id=6113e472-d532-4e74-8034-f69f81560e95');
  assert.ok(!/Exclusivo/.test(p.condiciones));
});

test('macro: segmento y nivel van a condiciones', () => {
  const p = convertir(ypf);
  assert.equal(p.rubro, 'combustible');
  assert.deepEqual(p.dias, [3]);
  assert.deepEqual(p.medios, ['qr-modo', 'nfc', 'credito', 'visa']);
  assert.match(p.condiciones, /Exclusivo Macro Selecta/);
  assert.match(p.condiciones, /Nivel 1/);
});

test('macro: comercio genérico se toma del título; cuotas', () => {
  const p = convertir(cinemark);
  assert.equal(p.comercio, 'Cinemark');
  assert.equal(p.tope, null);
  assert.deepEqual(p.dias, []);
  assert.deepEqual(p.medios, ['online', 'credito', 'visa', 'mastercard', 'amex']);
  const c = convertir(cuotas);
  assert.equal(c.cuotas, 18);
  assert.equal(c.titulo, 'Hasta 18 cuotas sin interés');
  assert.equal(c.rubro, 'hogar');
});
