import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerCategorias, leerListado, convertir, leerDetalle, aplicarDetalle, info } from '../src/fuentes/patagonia.js';

// HTML recortado del listado y del detalle de ahorrosybeneficios.bancopatagonia.com.ar (dic-2026).
const W = 'https://ahorrosybeneficios.bancopatagonia.com.ar/ahorrosybeneficios';
const menu = `<a href="${W}/rio-negro.html"  class="level-top" ><span>Río Negro</span></a>
<a href="${W}/modo.html"  class="level-top" ><span>MODO</span></a>
<a href="${W}/gastronomia.html"  class="level-top" ><span>Gastronomía</span></a>`;

const item = (id, slug, nombre, { dias, tope = 'Ver tope', etiqueta = '&nbsp;', modo = '', footer }) => `
<div class="product-item-info"
     id="product-item-info_${id}" data-container="product-grid">
  <div class="list-detalles-img"><a href="${W}/${slug}.html" class="product photo product-item-photo"></a></div>
  <div class="img-logo-modo">${modo}</div>
  <div class="list-detalles-beneficios"><div class="list-dias">${dias}</div></div>
  <div class="list-detalles-tope"><div class="list-tope">${tope}</div></div>
  <div class="div-row">
    <div class="list-promo6-price"><div class="list-promo-price-percentage"><p >${etiqueta}</p></div></div>
  </div>
  <div class="product details product-item-details">
    <strong class="product name product-item-name">
      <a class="product-item-link"
         href="${W}/${slug}.html">
        ${nombre}                            </a>
    </strong>
    <div class="list-promo-footer">${footer}</div>
    <div class="product-item-inner"></div>
  </div>
</div>`;
const nivel = (segs, valor) => `<div class="list-promo4-price"><div  class="list-promo-price-text">
  <p >${segs.map((s) => `<span class='misc-${s}'>${s.toUpperCase()}</span>`).join('')}</p></div>
  <div class="list-promo-price-percentage">${valor}</div></div>`;

const listado = [
  item(337, 'havanna', 'Havanna', { dias: 'Todos los días', etiqueta: 'Exclusivo NFC', footer: nivel(['clasica', 'plus', 'singular'], '30<span class="list-promo-price-percent">%</span>') }),
  item(501, 'freddo', 'Freddo', { dias: 'Sábados y Domingos', footer: nivel(['clasica', 'plus'], '15<span>%</span>') + nivel(['singular'], '25<span>%</span>') }),
  item(1100, 'megatone-agosto', 'Megatone', { dias: 'TODOS LOS Jueves', tope: 'Sin tope', modo: '<img src="modo.png">', footer: nivel(['clasica', 'plus', 'singular'], '<span class="ncuotas">12</span><span class="cuotas"> cuotas<br>sin interés</span>') }),
].join('\n');

const detalle = `<div class="block-info-detalles">
  <div class="name">Havanna</div><div class="dias">Todos los días</div>
  <div class="vigencia"> Del 01/07/2026 al 30/06/2027 </div>
  <div class="grilla-destaque">Exclusivo NFC</div></div>
  <div class="col-data" data-th="Tope">Tope: $20000</div>
  <div class="add-att add-cards"><div class="col-data" data-th=""><img src="${W}/media/wysiwyg/bp-marketplace/beneficios/visa.png" alt="Visa" title="Visa"><img src="${W}/media/wysiwyg/bp-marketplace/beneficios/visacontactless.png" alt="Visa Contactless"><img src="${W}/media/wysiwyg/bp-marketplace/beneficios/googlepay.png" alt="Google Pay"></div></div>
  <img src="${W}/media/wysiwyg/bp-marketplace/beneficios/icon-modo.png" alt="MODO">
  <div id="popup-modal">Legales Patagonia Clásica, Plus y Singular<br /><br />
CARTERA DE CONSUMO.PROMOCIÓN VÁLIDA DESDE EL 01/07/26 AL 30/06/27 EN HAVANNA. ABONANDO CON GOOGLE PAY Y APPLE PAY CON LAS TARJETAS DE CREDITO VISA RECIBIRA UN 30% DE DESCUENTO. TOPE DE DEVOLUCIÓN $20.000 POR MES. EL BENEFICIO NO APLICA PARA BILLETERAS VIRTUALES A EXCEPCION DE MODO, GOOGLE PAY Y APPLE PAY.</div>`;

test('patagonia: info', () => {
  assert.equal(info.id, 'patagonia');
  assert.ok(info.pausaMs >= 1000);
});

test('patagonia: categorías del menú, las de rubro primero', () => {
  const c = leerCategorias(menu);
  assert.deepEqual(c.map((x) => x.nombre), ['Gastronomía', 'Río Negro', 'MODO']);
  assert.equal(c[0].url, `${W}/gastronomia.html`);
});

test('patagonia: listado', () => {
  const l = leerListado(listado);
  assert.equal(l.length, 3);
  assert.equal(l[0].id, 337);
  assert.equal(l[0].nombre, 'Havanna');
  assert.equal(l[0].etiqueta, 'Exclusivo NFC');
  assert.equal(l[1].niveles.length, 2);
  assert.deepEqual(l[1].niveles[1].segmentos, ['Singular']);
  assert.equal(l[2].niveles[0].cuotas, 12);
  assert.equal(l[2].modo, true);
});

test('patagonia: convertir', () => {
  const [hav, fre, meg] = leerListado(listado);
  const p = convertir(hav, ['Gastronomía', 'Verano']);
  assert.equal(p.id, 'patagonia:337');
  assert.equal(p.entidad, 'patagonia');
  assert.equal(p.rubro, 'gastronomia');
  assert.equal(p.titulo, '30%');
  assert.equal(p.descuentoPct, 30);
  assert.deepEqual(p.dias, []);
  assert.deepEqual(p.medios, ['nfc']);
  assert.equal(p.condiciones, 'Exclusivo NFC.');
  assert.equal(p.url, `${W}/havanna.html`);

  const f = convertir(fre, ['Gastronomía']);
  assert.equal(f.titulo, '15% Clásica/Plus · 25% Singular');
  assert.equal(f.descuentoPct, 25);
  assert.deepEqual(f.dias, [6, 7]);

  const m = convertir(meg, ['Río Negro', 'Hogar']); // "Río Negro" no es rubro
  assert.equal(m.rubro, 'hogar');
  assert.equal(m.cuotas, 12);
  assert.equal(m.descuentoPct, null);
  assert.deepEqual(m.dias, [4]);
  assert.ok(m.medios.includes('qr-modo'));
  assert.match(m.condiciones, /Sin tope\./);
});

test('patagonia: detalle', () => {
  const d = leerDetalle(detalle);
  assert.equal(d.desde, '2026-07-01');
  assert.equal(d.hasta, '2027-06-30');
  assert.deepEqual(d.tope, { monto: 20000, frecuencia: 'Mensual' });
  for (const m of ['visa', 'nfc', 'google-pay', 'credito']) assert.ok(d.medios.includes(m), m);
  assert.ok(!d.medios.includes('qr-modo')); // "a excepción de MODO" y el ícono del menú no cuentan
  assert.match(d.condiciones, /^CARTERA DE CONSUMO\./);
  assert.match(d.condiciones, /\$20\.000 POR MES/);

  const p = aplicarDetalle(convertir(leerListado(listado)[0], ['Gastronomía']), detalle);
  assert.equal(p.desde, '2026-07-01');
  assert.equal(p.meta.detalle, true);
  assert.ok(p.medios.includes('nfc') && p.medios.includes('visa'));
});
