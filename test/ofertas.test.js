import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mensajesDesdeHtml, convertir, leerPrecio, leerCupon, tiendaDe, textoPlano, precioFinal, separarLista, sinContactos } from '../src/ofertas.js';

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

test('ofertas: botón fuera del texto y posts de cotización', () => {
  const conBoton = '<div class="tgme_widget_message_wrap"><div data-post="c/5"><div class="tgme_widget_message_text js-message_text">Cupón $5.000 OFF</div><a class="tgme_widget_message_inline_button url_button" href="https://meli.la/abc">VER</a><time datetime="2026-12-24T12:00:00+00:00"></time></div></div>';
  const [m] = mensajesDesdeHtml(conBoton, 'c');
  assert.deepEqual(m.links, ['https://meli.la/abc']);
  assert.equal(convertir({ canal: 'c', id: 1, texto: '💵 DÓLAR hoy $ 1.500', links: [] }, {}), null);
});

test('ofertas: precio final y no el de antes, ni el monto del cupón', () => {
  assert.equal(precioFinal('Aire Sansei\n❌ Antes: $1.499.999\n✅ AHORA: $663.399\n📉 Ahorrás $836.600').monto, 663399);
  assert.equal(precioFinal('Zapatilla\n💰 $89.900 ➔ $34.740 (61% OFF)').monto, 34740);
  assert.equal(precioFinal('Cupón $15.000 OFF (Compra mínima $150.000)'), null);
  assert.equal(leerCupon('Fijate si entra este cupón:\n\n✨ VERANOEXPLOTA\n\n💸 $15.000 OFF'), 'VERANOEXPLOTA');
});

test('ofertas: separa las listas por producto', () => {
  const m = { canal: 'c', id: 9, fecha: null, links: ['https://a/1', 'https://a/2', 'https://a/3'], texto: 'Súper\n1. Soja: $505,20 (60% off) en Coto\n2. Arvejas: $531 en Coto\n3. Esponja: $1.253 en Ecomodico' };
  const os = separarLista(m).map((x) => convertir(x, {}));
  assert.deepEqual(os.map((o) => [o.id, o.precio, o.url]), [['c:9-1', 505, 'https://a/1'], ['c:9-2', 531, 'https://a/2'], ['c:9-3', 1253, 'https://a/3']]);
  assert.equal(os[0].post, 'https://t.me/c/9');
});

test('ofertas: no publica datos de contacto de personas', () => {
  const t = sinContactos('Escribime a juan.perez@mail.com o @juanperez, wsp 11 5555-4444 o +54 9 11 5555 4444. Sale $1.499.999');
  assert.doesNotMatch(t, /juan|5555/);
  assert.match(t, /\$1\.499\.999/);
});
