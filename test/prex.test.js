import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, comercioDesdeTitulo, leerTope, leerVigencia, esDescuento, datosDesdeHtml, sinHtml, info } from '../src/fuentes/prex.js';

// Recortes reales de prexcard.com.ar/promociones y /promociones/ypf (dic-2026).
const ypf = {
  id: 198, promotion_title: '10% de reintegro en cargas de combustible  a través de App YPF', promotion_description: 'Lunes',
  publication_start: '2024-08-23', publication_end: '2027-01-01', approved: 1, name: 'ypf', is_promotion: 1, priority: 996,
};
const ypfDetalle = {
  description: '<h2>Los lunes, obtené 10% de reintegro en cargas de combustible pagando con tu tarjeta Prex a través de App YPF. \r\n<br>\r\nCompra mínima para la aplicación del reintegro: $35.000. Tope de reintegro: $ 6.000 por semana por usuario.</h2><h3>Términos y Condiciones</h3><p><br>\r\n1. Beneficio: 10% de reintegro abonando con tarjetas Prex registradas en App YPF, los días lunes en toda la República Argentina.</p><p>2. Promoción válida desde el 28/09/2026 hasta el 31/12/2026.</p><p>3. Tope máximo de reintegro por semana: $6.000. Mínimo de compra: $35.000.</p>',
};
const transferencias = { id: 105, promotion_title: 'Transferí al exterior, ¡sin comisión!', promotion_description: 'Desde la App', name: 'transferencias', approved: 1, is_promotion: 1 };

test('prex: info', () => {
  assert.equal(info.id, 'prex');
  assert.equal(info.entidad, 'prex');
  assert.ok(info.pausaMs >= 1000);
});

test('prex: comercio desde el título', () => {
  assert.equal(comercioDesdeTitulo(ypf.promotion_title, 'ypf'), 'YPF');
  assert.equal(comercioDesdeTitulo('Hasta 10% de descuento en Sony Store', 'sony'), 'Sony Store');
  assert.equal(comercioDesdeTitulo('50% OFF en tu viaje con Cabify', 'cabify50'), 'Cabify');
  assert.equal(comercioDesdeTitulo('Hasta 60% OFF en Asistencia al Viajero', 'axa-off'), 'Asistencia al Viajero');
  assert.equal(comercioDesdeTitulo('20% OFF en Centro de e-Learning UTN BA con Prex', 'utnba'), 'Centro de e-Learning UTN BA');
  assert.equal(comercioDesdeTitulo('20% off en Coderhouse pagando con tu Prex', 'coderhouse'), 'Coderhouse');
  assert.equal(comercioDesdeTitulo('20% de reintegro en compra de millas Smiles!', 'smiles-millas'), 'Smiles');
  assert.equal(comercioDesdeTitulo('todo en minúsculas', 'vstore'), 'Vstore');
});

test('prex: tope y vigencia', () => {
  assert.deepEqual(leerTope('Tope de reintegro: $ 6.000 por semana por usuario.'), { monto: 6000, frecuencia: 'Semanal' });
  assert.deepEqual(leerTope('Tope de descuento por viaje: $ 4.000, válido para usuarios nuevos'), { monto: 4000, frecuencia: 'Por compra' });
  assert.deepEqual(leerTope('Tope de reintegro: $20.000 por usuario, por toda la promoción.'), { monto: 20000, frecuencia: 'Por vigencia' });
  assert.equal(leerTope('Sin tope'), null);
  assert.deepEqual(leerVigencia('Promoción válida todos los días, desde el 01/11/2026 hasta el 31/12/2026.'), { desde: '2026-11-01', hasta: '2026-12-31' });
  assert.deepEqual(leerVigencia('nada'), { desde: null, hasta: null });
});

test('prex: convertir con detalle', () => {
  const p = convertir(ypf, ypfDetalle);
  assert.equal(p.id, 'prex:198');
  assert.equal(p.entidad, 'prex');
  assert.equal(p.fuente, 'prex');
  assert.equal(p.comercio, 'YPF');
  assert.equal(p.rubro, 'combustible');
  assert.equal(p.titulo, '10% de reintegro en cargas de combustible a través de App YPF');
  assert.equal(p.descuentoPct, 10);
  assert.deepEqual(p.tope, { monto: 6000, frecuencia: 'Semanal' });
  assert.deepEqual(p.dias, [1]);
  assert.equal(p.desde, '2026-09-28');
  assert.equal(p.hasta, '2026-12-31');
  assert.deepEqual(p.medios, ['prepaga', 'mastercard']);
  assert.match(p.condiciones, /^Lunes\. Los lunes, obtené 10% de reintegro/);
  assert.doesNotMatch(p.condiciones, /Términos/);
  assert.equal(p.url, 'https://www.prexcard.com.ar/promociones/ypf');
});

test('prex: sin detalle sale igual, y una fecha puntual no fija días', () => {
  const p = convertir({ ...ypf, promotion_description: 'Lunes 28 de diciembre' });
  assert.deepEqual(p.dias, []);
  assert.equal(p.tope, null);
  assert.equal(p.desde, null);
});

test('prex: solo descuentos', () => {
  assert.ok(esDescuento(ypf));
  assert.ok(!esDescuento(transferencias));
});

test('prex: HTML', () => {
  const html = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { promotionsData: [ypf] } } })}</script>`;
  assert.equal(datosDesdeHtml(html).promotionsData.length, 1);
  assert.throws(() => datosDesdeHtml('<p>'), /__NEXT_DATA__/);
  assert.equal(sinHtml('<h2>Hola</h2><p>chau&nbsp;!</p>'), 'Hola chau !');
});
