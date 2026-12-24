import { test } from 'node:test';
import assert from 'node:assert/strict';
import { info, extraer, convertir, cuotasMax, leer } from '../src/fuentes/brubank.js';

// Recorte simplificado de brubank.com/beneficios (dic-2026).
const tarjeta = (color, oferta, comercio, parrafo) => `<div class="special-card-carousel card-promo-${color}"><img src="x.png"/>`
  + `<div class="carousell-text-wrapper card-promo-wrapper"><h4 class="text-color-white titulo-promo-${color}">${oferta}<br/>${comercio}</h4></div>`
  + `<p class="text-color-transparent-white parrafo-promo-${color}">${parrafo}</p></div>`;
const HTML = [
  tarjeta('dark', '<strong class="titulo-cuotas">Hasta 6 cuotas</strong><br/>sin interés', 'Nike',
    'Todos los días<br/><a href="http://help.brubank.com/es/articles/13109543-hasta-6-cuotas-sin-interes-en-nike-con-tu-tarjeta-de-credito-brubank" class="link-13">Ir a promo ›</a>'),
  tarjeta('dark', '<strong>30% de reintegro</strong>', 'Burger King',
    '<span class="span-tope">Tope de reintegro: $6.000<br/>&#x200d;</span>Todos los días<br/><a href="https://help.brubank.com/es/articles/12996234-todos-los-dias-30-off-en-burger-king-comprando-con-tu-tarjeta-de-debito-y-credito-visa-brubank?_gl=1*abc" class="link-13">Ir a promo ›</a>'),
  '<p class="parrafo-beneficios">¿Qué estás esperando para tener Plan Ultra? <a href="/descargar-app">Descargar</a></p>',
  tarjeta('purple', '<strong>30% de reintegro</strong>', 'Cabify',
    'Viernes, sábados y domingos.<br/><a href="https://help.brubank.com/es/articles/9010662-cabify-con-tu-tarjeta-visa-brubank" class="link-13">Ir a promo ›</a>'),
  '<p>¿Qué estás esperando para tener Plan Plus? </p>',
  tarjeta('light', '<strong>30% descuento</strong>', 'COTO',
    '<span class="span-tope">Sin tope<br/></span>Todos los jueves<br/><a href="https://help.brubank.com/es/articles/13977196-30-de-descuento-los-jueves-en-supermercados-coto" class="link-13">Ir a promo ›</a>'),
  tarjeta('light', '<strong>3 a 12 cuotas sin interés</strong>', 'Rock &amp; Feller&#x27;s',
    'Jueves a domingos<br/><a href="https://help.brubank.com/es/articles/1-x-tarjeta-de-credito" class="link-13">Ir a promo ›</a>'),
].join('\n');

test('brubank: info', () => {
  assert.equal(info.id, 'brubank');
  assert.equal(info.entidad, 'brubank');
  assert.ok(info.pausaMs >= 1000);
});

test('brubank: cuotas máximas', () => {
  assert.equal(cuotasMax('3, 6 y 12 cuotas sin interés'), 12);
  assert.equal(cuotasMax('Hasta 6 cuotas sin interés'), 6);
  assert.equal(cuotasMax('30% de reintegro'), null);
});

test('brubank: extrae tarjetas y su plan', () => {
  const xs = extraer(HTML);
  assert.equal(xs.length, 5);
  assert.deepEqual(xs.map((x) => x.plan), ['Ultra', 'Ultra', 'Plus', null, null]);
  assert.equal(xs[0].comercio, 'Nike');
  assert.equal(xs[0].oferta, 'Hasta 6 cuotas sin interés');
  assert.equal(xs[1].tope, 'Tope de reintegro: $6.000');
  assert.equal(xs[1].url, 'https://help.brubank.com/es/articles/12996234-todos-los-dias-30-off-en-burger-king-comprando-con-tu-tarjeta-de-debito-y-credito-visa-brubank');
  assert.equal(xs[4].comercio, "Rock & Feller's");
});

test('brubank: convierte', () => {
  const [nike, bk, cabify, coto, ryf] = extraer(HTML).map(convertir);
  assert.equal(nike.id, 'brubank:planultra-nike-cuotas');
  assert.equal(nike.cuotas, 6);
  assert.equal(nike.descuentoPct, null);
  assert.deepEqual(nike.medios, ['credito']);
  assert.match(nike.condiciones, /Exclusivo Plan Ultra/);
  assert.equal(nike.url.startsWith('https://'), true);

  assert.equal(bk.descuentoPct, 30);
  assert.deepEqual(bk.tope, { monto: 6000, frecuencia: null });
  assert.deepEqual(bk.dias, []);
  assert.deepEqual(bk.medios, ['credito', 'debito', 'visa']);
  assert.equal(bk.rubro, 'gastronomia');
  assert.equal(bk.hasta, null);

  assert.deepEqual(cabify.dias, [5, 6, 7]);
  assert.match(cabify.condiciones, /Exclusivo Plan Plus/);

  assert.equal(coto.id, 'brubank:todos-coto-pct');
  assert.equal(coto.tope, null);
  assert.deepEqual(coto.dias, [4]);
  assert.equal(coto.rubro, 'supermercados');
  assert.doesNotMatch(coto.condiciones, /Exclusivo/);

  assert.deepEqual(ryf.dias, [4, 5, 6, 7]);
  assert.equal(ryf.cuotas, 12);
});

test('brubank: leer() sin red', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => HTML });
  try {
    const r = await leer();
    assert.equal(r.promos.length, 5);
    assert.equal(r.completa, true);
  } finally {
    globalThis.fetch = original;
  }
});
