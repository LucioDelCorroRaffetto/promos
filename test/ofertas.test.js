import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mensajesDesdeHtml, convertir, leerPrecio, leerCupon, tiendaDe, textoPlano } from '../src/ofertas.js';

const html = `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="canalx/101">
<div class="tgme_widget_message_text js-message_text" dir="auto"><b>Canal X</b><br/>Zapatillas Topper <i class="emoji"><b>🔥</b></i> a $ 13.949<br/>CUPÓN: MELI20<br/><a href="https://meli.la/2NQcHnR">https://meli.la/2NQcHnR</a> <a href="https://t.me/otro">canal</a></div>
<time datetime="2026-12-24T11:54:00+00:00"></time></div></div>
<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="canalx/102">
<div class="tgme_widget_message_text js-message_text" dir="auto">Buen día a todos</div><time datetime="2026-12-24T12:00:00+00:00"></time></div></div>`;

test('ofertas: lee mensajes de la vista pública de Telegram', () => {
  const ms = mensajesDesdeHtml(html, 'canalx');
  assert.equal(ms.length, 2);
  assert.equal(ms[0].id, 101);
  assert.deepEqual(ms[0].links, ['https://meli.la/2NQcHnR']);
  const o = convertir(ms[0], { nombre: 'Canal X', tema: 'meli' });
  assert.equal(o.id, 'canalx:101');
  assert.equal(o.titulo, 'Zapatillas Topper 🔥 a $ 13.949');
  assert.equal(o.precio, 13949);
  assert.equal(o.moneda, 'ARS');
  assert.equal(o.cupon, 'MELI20');
  assert.equal(o.tienda, 'Mercado Libre');
  assert.equal(o.unPeso, false);
  assert.equal(convertir(ms[1], {}), null); // charla sin link ni precio
});

test('ofertas: precio, cupón y tienda', () => {
  assert.deepEqual(leerPrecio('Notebook a $1 !!!'), { monto: 1, moneda: 'ARS' });
  assert.deepEqual(leerPrecio('desde U$D 1.123 ida y vuelta'), { monto: 1123, moneda: 'USD' });
  assert.equal(leerPrecio('30% off'), null);
  assert.equal(leerCupon('usá el cupón de Mercado Pago'), null);
  assert.equal(leerCupon('Código: AHORRA5000'), 'AHORRA5000');
  assert.equal(tiendaDe('https://amzn.to/abc'), 'Amazon');
  assert.equal(textoPlano('a &amp; b<br/>U&#036;D'), 'a & b\nU$D');
});
