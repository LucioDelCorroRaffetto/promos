import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, convertirEntrada, promocionesDesdeHtml, fechaTexto, leerTope, info } from '../src/fuentes/uala.js';

// Recortes reales del __NEXT_DATA__ de uala.com.ar/promociones (dic-2026), sin imágenes ni metadatos.
const spec = (fields) => ({ sys: { id: 'spec' }, fields: { PromotionDisponibilidad: [{ fields: { Location: 'Todo el país' } }], ...fields } });

const grimoldi = {
  sys: { id: '6QRVXCtd3hzRpgaO68H167' },
  fields: {
    brand: 'Grimoldi', urlDeLaPromocion: 'grimoldi', previewTitle: '25% de reintegro', previewDescription: 'en tus compras',
    PromotionCategory: [{ fields: { Category: 'Ecommerce' } }],
    PromotionSpecs: [spec({
      titularDescuento: '25% de reintegro ', previewDescripcion: 'en tiendas online de Grupo Grimoldi pagando con Click to Pay.',
      promotionPayment: ['Tarjeta de Crédito', 'Tarjeta Prepaga'], PromotionDays: ['Sábado', 'Domingo'], PromotionPlace: ['Online'],
      PromotionDate: '31 de diciembre de 2026', PromotionCashback: '$80.000 por compra', PromotionCashDate: '7 dias hábiles',
      promotionLegal: 'Promoción ... válida los días sábados y domingos ... desde las 00:00hs del 05 de diciembre de 2026 hasta las 23:59hs del 31 de diciembre de 2026 ...',
    })],
  },
};

const sportclub = {
  sys: { id: '6CReo7313gFFfYZ1SzdZ2j' },
  fields: {
    brand: 'SportClub', urlDeLaPromocion: 'sportclub', previewTitle: '20% de descuento', previewDescription: 'en los planes Total y Plus mensual',
    PromotionCategory: [{ fields: { Category: 'Entretenimiento' } }],
    PromotionSpecs: [
      spec({ titularDescuento: '20% de descuento', previewDescripcion: 'en el Plan Total Mensual ingresando y aplicando el cupón Sport-Uala2', promotionPayment: ['Tarjeta Prepaga', 'Tarjeta de Crédito'], PromotionDays: ['Todos los días'], PromotionPlace: ['Online'], PromotionDate: 'Hasta el 31 de julio 2027', PromotionCashback: '-' }),
      spec({ titularDescuento: '20% de descuento', previewDescripcion: 'en el Plan Plus Mensual ingresando y aplicando el cupón SportUala2', promotionPayment: ['Tarjeta Prepaga', 'Tarjeta de Crédito'], PromotionDays: ['Todos los días'], PromotionPlace: ['Online'], PromotionDate: 'Hasta el 31 de julio 2027', PromotionCashback: '-' }),
    ],
  },
};

const sorteo = {
  sys: { id: '4rkj5zUKOx03tnEvD1NC6L' },
  fields: {
    brand: 'Sorteo', urlDeLaPromocion: 'sorteo', previewTitle: '¡Viajá a Punta Cana!',
    PromotionCategory: [{ fields: { Category: 'Turismo' } }],
    PromotionSpecs: [spec({ titularDescuento: '¡Participá por un viaje a Punta Cana!', promotionPayment: ['Tarjeta Prepaga'], PromotionDays: ['Todos los días'], PromotionDate: '30 de noviembre de 2026', PromotionCashback: 'No aplica' })],
  },
};

test('uala: info', () => {
  assert.equal(info.id, 'uala');
  assert.equal(info.entidad, 'uala');
  assert.ok(info.pausaMs >= 1000);
});

test('uala: fechas en texto', () => {
  assert.equal(fechaTexto('31 de diciembre de 2026'), '2026-12-31');
  assert.equal(fechaTexto('Hasta el 31 de julio 2027'), '2027-07-31');
  assert.equal(fechaTexto('30 de julio del 2027'), '2027-07-30');
  assert.equal(fechaTexto('5 de setiembre de 2027'), '2027-09-05');
  assert.equal(fechaTexto('pronto'), null);
});

test('uala: topes', () => {
  assert.deepEqual(leerTope('$80.000 por compra'), { monto: 80000, frecuencia: 'Por compra' });
  assert.deepEqual(leerTope('$6.000 semanal'), { monto: 6000, frecuencia: 'Semanal' });
  assert.deepEqual(leerTope('$20.000 por mes'), { monto: 20000, frecuencia: 'Mensual' });
  assert.deepEqual(leerTope('$25000 por viaje'), { monto: 25000, frecuencia: 'Por compra' });
  assert.equal(leerTope('Sin tope'), null);
  assert.equal(leerTope('-'), null);
});

test('uala: convertir promo con días, tope y Click to Pay', () => {
  const p = convertir(grimoldi);
  assert.equal(p.id, 'uala:6QRVXCtd3hzRpgaO68H167');
  assert.equal(p.entidad, 'uala');
  assert.equal(p.fuente, 'uala');
  assert.equal(p.comercio, 'Grimoldi');
  assert.equal(p.rubro, 'indumentaria');
  assert.equal(p.titulo, '25% de reintegro en tiendas online de Grupo Grimoldi pagando con Click to Pay.');
  assert.equal(p.descuentoPct, 25);
  assert.equal(p.cuotas, null);
  assert.deepEqual(p.tope, { monto: 80000, frecuencia: 'Por compra' });
  assert.deepEqual(p.dias, [6, 7]);
  assert.equal(p.desde, '2026-12-05');
  assert.equal(p.hasta, '2026-12-31');
  assert.deepEqual(p.medios, ['credito', 'prepaga', 'mastercard', 'click-to-pay']);
  assert.match(p.condiciones, /Modalidad: Online\. Acreditación: 7 dias hábiles\.$/);
  assert.equal(p.url, 'https://www.uala.com.ar/promociones/grimoldi');
});

test('uala: varias variantes -> varias promos; sorteos afuera', () => {
  const ps = convertirEntrada(sportclub);
  assert.deepEqual(ps.map((p) => p.id), ['uala:6CReo7313gFFfYZ1SzdZ2j', 'uala:6CReo7313gFFfYZ1SzdZ2j-2']);
  assert.equal(ps[0].rubro, 'entretenimiento');
  assert.equal(ps[0].tope, null);
  assert.deepEqual(ps[0].dias, []);
  assert.equal(ps[0].hasta, '2027-07-31');
  assert.doesNotMatch(ps[0].condiciones, /Acreditación/);
  assert.deepEqual(convertirEntrada(sorteo), []);
});

test('uala: categoría genérica -> decide la descripción antes que el nombre', () => {
  const coder = { sys: { id: 'x' }, fields: { brand: 'Coderhouse', PromotionCategory: [{ fields: { Category: 'Ecommerce' } }], PromotionSpecs: [spec({ titularDescuento: '20% de descuento adicional', previewDescripcion: 'Aprovechá un 20% OFF EXTRA en carreras y cursos.' })] } };
  assert.equal(convertir(coder).rubro, 'educacion');
});

test('uala: lee el listado del HTML', () => {
  const datos = { props: { pageProps: { page: { components: [{ navbarWeb: {} }, { componentName: 'Container', promociones: [grimoldi, sorteo] }] } } } };
  const html = `<html><script id="__NEXT_DATA__" type="application/json" nonce="abc">${JSON.stringify(datos)}</script></html>`;
  const lista = promocionesDesdeHtml(html);
  assert.equal(lista.length, 2);
  assert.throws(() => promocionesDesdeHtml('<html></html>'), /__NEXT_DATA__/);
});
