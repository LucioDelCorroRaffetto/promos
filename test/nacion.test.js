import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, leerDias, leerMedios, promosDeNextData, nextDataDeHTML, info } from '../src/fuentes/nacion.js';

const SHELL = {
  _id: '69aafbd11accd7d7539f619b',
  activeDays: ['FR'],
  additionalDescription: '',
  description: '',
  startDate: '2026-03-06T00:00:00.000Z',
  endDate: '2027-01-31T00:00:00.000Z',
  incentive: {
    custom: { value: 'en un pago' },
    discount: { value: 20, cashbackFrequency: 'monthly', cashbackLimit: 10000, cashbackType: ['client'] },
    installment: { value: [] },
    shortCustom: { value: '' },
    extra: [],
  },
  name: 'bna-shell-base',
  promotionProducts: ['mc-credit', 'visa-credit', 'bna+_exclusive', 'bna+'],
  promotionTitle: 'Shell',
  url: 'https://semananacion.com.ar/semananacion/shell',
  categories: [{ label: 'Combustibles', value: 'combustibles' }],
};

const FIESTAS = {
  _id: 'f1',
  activeDays: ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'],
  additionalDescription: '<b>¡ACUMULABLE CON OTRAS PROMOCIONES BNA!</b><br>Compra mínima: $30.000',
  startDate: '2026-12-18T00:00:00.000Z',
  endDate: '2026-12-24T00:00:00.000Z',
  incentive: { discount: { value: 30, cashbackLimit: null }, installment: { value: [12], type: 'limit' }, custom: { value: '' } },
  promotionProducts: ['visa-credit', 'mc-credit', 'pay-with-bna-through-app', 'modo'],
  promotionTitle: 'Felices Fiestas',
  url: 'felicesfiestas2026',
  categories: [{ label: 'Librerías' }, { label: 'Jugueterías' }, { label: 'Perfumerías' }],
};

const PIRELLI = {
  _id: 'p1',
  activeDays: ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'],
  startDate: '2026-09-01T00:00:00.000Z',
  endDate: '2027-01-31T00:00:00.000Z',
  incentive: { discount: { value: 0, cashbackLimit: null }, installment: { value: [3, 6, 12], type: 'single' }, custom: { value: '' } },
  promotionProducts: ['visa-credit', 'mc-credit'],
  promotionTitle: 'PIRELLI',
  url: 'https://semananacion.com.ar/semananacion/pirelli',
  categories: [{ label: 'Rodados' }],
};

test('nacion: info con la interfaz de las fuentes', () => {
  assert.equal(info.id, 'nacion');
  assert.equal(info.entidad, 'nacion');
  assert.ok(info.pausaMs >= 1000);
});

test('nacion: días y medios', () => {
  assert.deepEqual(leerDias(['FR']), [5]);
  assert.deepEqual(leerDias(['SU', 'MO']), [1, 7]);
  assert.deepEqual(leerDias(['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']), []);
  assert.deepEqual(leerDias([]), []);
  assert.deepEqual(leerMedios(['mc-credit', 'visa-credit', 'modo', 'bna+']), ['credito', 'mastercard', 'visa', 'qr-modo', 'bna+']);
  assert.deepEqual(leerMedios(['mc-debit']), ['debito', 'mastercard']);
});

test('nacion: saca las promos de __NEXT_DATA__ sin repetir', () => {
  const nd = { props: { pageProps: { data: { pages: [{ components: [
    { type: 'itemsCarousel', extraData: { promotions: [SHELL, { _id: 'grupo', name: 'bna-grupo-marcas' }] } },
    { type: 'itemsCarousel', extraData: { promotions: [SHELL, PIRELLI] } },
  ] }] } } } };
  const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nd)}</script></html>`;
  const promos = promosDeNextData(nextDataDeHTML(html));
  assert.deepEqual(promos.map((p) => p._id), [SHELL._id, 'p1']);
  assert.throws(() => nextDataDeHTML('<html></html>'), /__NEXT_DATA__/);
});

test('nacion: convierte Shell (viernes, 20%, tope mensual)', () => {
  const p = convertir(SHELL);
  assert.equal(p.id, 'nacion:69aafbd11accd7d7539f619b');
  assert.equal(p.entidad, 'nacion');
  assert.equal(p.fuente, 'nacion');
  assert.equal(p.comercio, 'Shell');
  assert.equal(p.rubro, 'combustible');
  assert.equal(p.titulo, '20% de ahorro y en un pago');
  assert.equal(p.descuentoPct, 20);
  assert.equal(p.cuotas, null);
  assert.deepEqual(p.tope, { monto: 10000, frecuencia: 'Mensual' });
  assert.deepEqual(p.dias, [5]);
  assert.equal(p.desde, '2026-03-06');
  assert.equal(p.hasta, '2027-01-31');
  assert.deepEqual(p.medios, ['credito', 'mastercard', 'visa', 'bna+']);
  assert.equal(p.url, 'https://semananacion.com.ar/semananacion/shell');
});

test('nacion: % + cuotas, varias categorías, url relativa y condiciones sin HTML', () => {
  const p = convertir(FIESTAS);
  assert.equal(p.titulo, '30% de ahorro y hasta 12 cuotas sin interés');
  assert.equal(p.descuentoPct, 30);
  assert.equal(p.cuotas, 12);
  assert.equal(p.tope, null);
  assert.deepEqual(p.dias, []);
  assert.equal(p.rubro, 'educacion'); // usa la primera categoría (Librerías), no "Perfumerías"
  assert.ok(p.medios.includes('qr-modo'));
  assert.equal(p.url, 'https://semananacion.com.ar/semananacion/felicesfiestas2026');
  assert.equal(p.condiciones, '¡ACUMULABLE CON OTRAS PROMOCIONES BNA! Compra mínima: $30.000');
});

test('nacion: solo cuotas, con opciones 3, 6 o 12', () => {
  const p = convertir(PIRELLI);
  assert.equal(p.descuentoPct, null);
  assert.equal(p.cuotas, 12);
  assert.equal(p.titulo, '3, 6 o 12 cuotas sin interés');
});
