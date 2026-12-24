import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, beneficiosDesdeHtml, leerTope, medio } from '../src/fuentes/personalpay.js';

const ejemplo = {
  id: 9519, discounts: '15%', benefitValue: '15% de reintegro', title: 'Cooperativa Obrera',
  name: 'total de la compra', description: 'Compra Online Exclusivo', days: ['Miércoles', 'Jueves'],
  subtitle: 'Miércoles y jueves.', dueDate: '2027-02-28T00:00:00.000Z', legal: '',
  paymentMethods: [{ id: '6', name: 'Tarjeta Visa Personal Pay' }], typeCode: 'Cashback', channelName: 'Exclusivo',
  heading: 'Supermercado',
  levels: [{ code: 'LVL00', name: 'Todos los usuarios', discountValue: '15%', limitAmount: '$10000', renewal: 'Se renueva los Lunes', typeLimit: '1 vez por semana' }],
  limitAmount: '$10.000',
};

test('personalpay: convierte un beneficio', () => {
  const p = convertir(ejemplo);
  assert.equal(p.id, 'personalpay:9519');
  assert.equal(p.comercio, 'Cooperativa Obrera');
  assert.equal(p.rubro, 'supermercados');
  assert.equal(p.descuentoPct, 15);
  assert.deepEqual(p.tope, { monto: 10000, frecuencia: 'Semanal' });
  assert.deepEqual(p.dias, [3, 4]);
  assert.equal(p.hasta, '2027-02-28');
  assert.deepEqual(p.medios, ['visa']);
});

test('personalpay: tope mensual, 2x1 sin % y medios', () => {
  assert.deepEqual(leerTope({ levels: [{ code: 'LVL00', limitAmount: '$5000', renewal: 'Se renueva el primer día de cada mes', typeLimit: '4 veces por mes' }] }), { monto: 5000, frecuencia: 'Mensual' });
  assert.equal(leerTope({ levels: [] }), null);
  assert.equal(convertir({ ...ejemplo, discounts: '2x1', benefitValue: '2x1' }).descuentoPct, null);
  assert.equal(medio('Cualquier QR escaneado desde Personal Pay'), 'qr');
  assert.equal(medio('NFC desde Pagar sin contacto en la app (Android)'), 'nfc');
});

test('personalpay: lee el __NEXT_DATA__', () => {
  const datos = { props: { pageProps: { onDemandProps: { initialBenefits: { data: { benefits: [ejemplo] } } } } } };
  const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(datos)}</script></html>`;
  assert.equal(beneficiosDesdeHtml(html).length, 1);
  assert.throws(() => beneficiosDesdeHtml('<html></html>'));
});
