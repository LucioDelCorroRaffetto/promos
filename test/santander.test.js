import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, leerDias, sinHtml, info } from '../src/fuentes/santander.js';

// Recortes reales de /bff-benefits/brands/<id> (dic-2026), sin imágenes ni legales largos.
const cafe = {
  startDatePublication: '2026-12-01T00:00:00', endDatePublication: '2027-02-28T00:00:00',
  id: 8303, idPromotion: 14560,
  monday: false, tuesday: true, wednesday: true, thursday: false, friday: false, saturday: false, sunday: false, fullWeek: false,
  customerDiscount: 20, topAmount: 20000,
  additionalText: '<p><span>Pagando a través de la </span><strong>App Santander</strong><span>.</span></p><p></p><p>Beneficio exclusivo para clientes suscriptos a <strong>Sorpresa Santander</strong>.</p>',
  initialQuote: 0, finalQuote: 0, interestFreeFees: false,
  legal: '<p>Válido todos los martes y miércoles en locales adheridos abonando con QR a través de la App Santander o App MODO con Tarjeta Santander Visa crédito y/o débito.</p>',
  paymentType: { id: 3, description: 'QR + NFC - Modo', code: 'M' },
  frecuency: { id: 2, description: 'Mensual', code: 'M' },
  tag: { id: 2, description: 'Sorpresa', code: 'SOR' },
  brands: [{ id: 60, name: 'Café Martínez' }],
  categories: [{ id: 11, description: 'Gastronomía', code: 'GAS' }, { id: 36, description: 'Modo', code: 'MOD' }, { id: 58, description: 'Exclusiva Visa', code: 'EXV' }],
  texts: { title: '20% de ahorro', description: 'Tope de reintegro: $20.000 mensual', discount: 20 },
};

const cuotas = {
  startDatePublication: '2026-10-07T00:00:00', endDatePublication: '2027-03-31T00:00:00',
  id: 7956, monday: false, tuesday: false, wednesday: true, thursday: false, friday: false, saturday: false, sunday: false, fullWeek: false,
  customerDiscount: 20, topAmount: null, additionalText: '', initialQuote: 2, finalQuote: 3, interestFreeFees: true,
  legal: 'Válida en los locales adheridos, abonando con Tarjetas Santander Visa y American Express de crédito.',
  paymentType: { id: 1, description: 'No Aplica', code: 'N' },
  frecuency: { id: 1, description: 'No Aplica', code: 'N' },
  tag: { id: 7, description: 'Exclusivo Visa', code: 'EXV' },
  brands: [{ id: 38, name: 'Arredo' }],
  categories: [{ id: 18, description: 'Varios', code: 'VAR' }, { id: 41, description: 'Getnet', code: 'GET' }],
  texts: { title: '20% de ahorro + hasta 3 cuotas sin interés', description: 'Sin tope de reintegro', discount: 20, fees: 3 },
};

test('santander: info', () => {
  assert.equal(info.id, 'santander');
  assert.equal(info.entidad, 'santander');
  assert.ok(info.pausaMs >= 1000);
});

test('santander: días', () => {
  assert.deepEqual(leerDias(cafe), [2, 3]);
  assert.deepEqual(leerDias({ ...cafe, fullWeek: true }), []);
  const todos = Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => [d, true]));
  assert.deepEqual(leerDias(todos), []);
  assert.deepEqual(leerDias({ sunday: true }), [7]);
});

test('santander: sinHtml', () => {
  assert.equal(sinHtml('<p>Pagando con QR.</p><p>Beneficio <strong>Sorpresa</strong>.</p>'), 'Pagando con QR. Beneficio Sorpresa.');
  assert.equal(sinHtml('App Santander.Compra mínima: $20.000'), 'App Santander. Compra mínima: $20.000');
  assert.equal(sinHtml(null), '');
});

test('santander: convertir promo con tope, días y QR', () => {
  const p = convertir(cafe, { id: 60, name: 'Café Martínez' });
  assert.equal(p.id, 'santander:8303-60');
  assert.equal(p.entidad, 'santander');
  assert.equal(p.fuente, 'santander');
  assert.equal(p.comercio, 'Café Martínez');
  assert.equal(p.rubro, 'gastronomia');
  assert.equal(p.titulo, '20% de ahorro');
  assert.equal(p.descuentoPct, 20);
  assert.equal(p.cuotas, null);
  assert.deepEqual(p.tope, { monto: 20000, frecuencia: 'Mensual' });
  assert.deepEqual(p.dias, [2, 3]);
  assert.equal(p.desde, '2026-12-01');
  assert.equal(p.hasta, '2027-02-28');
  for (const m of ['qr-modo', 'nfc', 'credito', 'debito', 'visa']) assert.ok(p.medios.includes(m), m);
  assert.match(p.condiciones, /^Tope de reintegro: \$20\.000 mensual\. Pagando a través de la App Santander\./);
  assert.doesNotMatch(p.condiciones, /Programa:/); // ya lo dice el texto extra
  assert.equal(p.url, 'https://www.santander.com.ar/personas/beneficios#/publication?brandId=060&programId=8303');
});

test('santander: convertir promo con cuotas, sin tope, categoría "Varios"', () => {
  const p = convertir(cuotas); // sin marca explícita: usa brands[0]
  assert.equal(p.id, 'santander:7956-38');
  assert.equal(p.comercio, 'Arredo');
  assert.equal(p.rubro, 'otros');
  assert.equal(p.cuotas, 3);
  assert.equal(p.tope, null);
  assert.deepEqual(p.dias, [3]);
  assert.ok(p.medios.includes('amex'));
  assert.ok(p.medios.includes('credito'));
  assert.ok(!p.medios.includes('qr-modo'));
  assert.equal(p.condiciones, 'Sin tope de reintegro.');
});

test('santander: misma publicación en dos marcas -> dos promos distintas', () => {
  const a = convertir(cuotas, { id: 38, name: 'Arredo' });
  const b = convertir(cuotas, { id: 1197, name: 'Libreria Lerma' });
  assert.notEqual(a.id, b.id);
  assert.equal(b.rubro, 'educacion');
});

test('santander: cuotas fijas (con interés) no cuentan como sin interés; tope por vigencia', () => {
  const p = convertir({ ...cafe, interestFreeFees: false, finalQuote: 3, topAmount: 825000, frecuency: { description: 'Vigencia de la campania', code: 'V' } });
  assert.equal(p.cuotas, null);
  assert.deepEqual(p.tope, { monto: 825000, frecuencia: 'Por vigencia' });
});
