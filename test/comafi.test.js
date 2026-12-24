import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, aplicarDetalle, leerDetalle, leerDias, leerTabla, fechaAAMMDD, linkPromo, info } from '../src/fuentes/comafi.js';

// Recortes reales de /json/apps/benefits.aspx y de la página de la promo (dic-2026).
const tucson = { i: 16251, t: 407, c: [1352], d: '25', q: '', a: '23456', b: 'Tucson', ct: '+5% CON MASTERCARD', cti: [22], r: [1233], o: [191, 195], f: 261201, e: 270131, pr: [152, 151] };
const farmacity = { i: 15797, t: 409, c: [], d: '15', q: '3', a: '6', b: 'Farmacity', ct: 'MODO', cti: [44], r: [1237], o: [161, 162], f: 260807, e: 261231 };
const tablas = {
  rubros: leerTabla('Trades=[{"id":1233,"name":"Gastronomía"},{"id":1237,"name":"Salud"}]'),
  productos: leerTabla('Products=[{"id":161,"name":"Tarjeta de crédito Visa"},{"id":162,"name":"Tarjeta de crédito Mastercard"},{"id":164,"name":"Tarjeta de débito Visa"}]'),
};
const html = `<meta name="description" content="Gastronomía - 25% - Tope de reintegro por mes: $ 50000 - Consultar vigencia" />
<p>Desde el 01/12/2026 hasta el 31/01/2027</p><strong>EXCLUSIVO MODO</strong>
<h4>condiciones de la promoción:</h4>
<div class="comment more">Oferta exclusiva para la cartera de consumo. Promoción válida de lunes a viernes abonando con tarjetas de crédito Visa Signature y Mastercard Black. 25% de ahorro abonando a través de MODO. Tope de reintegro mensual de $50.000.</div>`;

test('comafi: info y utilidades', () => {
  assert.equal(info.id, 'comafi');
  assert.ok(info.pausaMs >= 1000);
  assert.equal(fechaAAMMDD(261201), '2026-12-01');
  assert.equal(fechaAAMMDD(''), null);
  assert.equal(tablas.rubros.get(1233), 'Gastronomía');
  assert.equal(leerTabla('nada').size, 0);
  assert.equal(linkPromo({ i: 16352, b: "Rock&Feller's" }), 'https://www.promocionescomafi.com/16352-RockFellers.benefit.aspx');
  assert.equal(linkPromo({ i: 1, b: 'Café Martínez' }), 'https://www.promocionescomafi.com/1-Cafe-Martinez.benefit.aspx');
});

test('comafi: días (1 = domingo en la fuente)', () => {
  assert.deepEqual(leerDias('23456'), [1, 2, 3, 4, 5]);
  assert.deepEqual(leerDias('1234567'), []);
  assert.deepEqual(leerDias('17'), [6, 7]);
  assert.deepEqual(leerDias('6'), [5]);
  assert.deepEqual(leerDias(''), []);
});

test('comafi: convertir % con segmento', () => {
  const p = convertir(tucson, tablas);
  assert.equal(p.id, 'comafi:16251');
  assert.equal(p.entidad, 'comafi');
  assert.equal(p.comercio, 'Tucson');
  assert.equal(p.rubro, 'gastronomia');
  assert.equal(p.titulo, '25% de ahorro (+5% CON MASTERCARD)');
  assert.equal(p.descuentoPct, 25);
  assert.equal(p.cuotas, null);
  assert.deepEqual(p.dias, [1, 2, 3, 4, 5]);
  assert.equal(p.desde, '2026-12-01');
  assert.equal(p.hasta, '2027-01-31');
  for (const m of ['visa', 'mastercard', 'credito']) assert.ok(p.medios.includes(m), m);
  assert.equal(p.condiciones, 'Exclusivo clientes Único Black.');
  assert.equal(p.url, 'https://www.promocionescomafi.com/16251-Tucson.benefit.aspx');
});

test('comafi: convertir % + cuotas sin interés con MODO', () => {
  const p = convertir(farmacity, tablas);
  assert.equal(p.rubro, 'farmacia');
  assert.equal(p.titulo, '15% de ahorro + 3 cuotas sin interés (MODO)');
  assert.equal(p.cuotas, 3);
  assert.deepEqual(p.dias, [5]);
  assert.ok(p.medios.includes('qr-modo'));
  assert.equal(p.condiciones, '');
  // cuotas fijas no son "sin interés"
  assert.equal(convertir({ ...farmacity, t: 417 }, tablas).cuotas, null);
});

test('comafi: detalle (tope y condiciones)', () => {
  const d = leerDetalle(html);
  assert.deepEqual(d.tope, { monto: 50000, frecuencia: 'Mensual' });
  assert.match(d.condiciones, /^Oferta exclusiva para la cartera de consumo\./);
  assert.equal(d.modo, true);
  const p = aplicarDetalle(convertir(tucson, tablas), html);
  assert.deepEqual(p.tope, { monto: 50000, frecuencia: 'Mensual' });
  assert.ok(p.medios.includes('qr-modo'));
  assert.match(p.condiciones, /^Exclusivo clientes Único Black\. Oferta exclusiva/);
  assert.equal(p.meta.detalle, true);
  assert.equal(leerDetalle('<html></html>').tope, null);
});
