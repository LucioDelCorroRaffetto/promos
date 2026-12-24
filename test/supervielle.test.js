import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, extraerTarjetas, leerDias, leerVigencia, montoAR, resolverRSC, info } from '../src/fuentes/supervielle.js';

// Recortes reales del payload RSC de supervielle.com.ar/personas/beneficios (dic-2026).
const autoshopModo = {
  id: 'b701d45f-f31f-4c21-aa7e-66ffc8b98997', name: 'Autoshop con MODO', logo: null,
  rubro: { value: 'automotor', label: 'Automotor' }, oferta: '15% de ahorro',
  dias: ['jue', 'vie', 'sab'], tipos: ['ahorro'], medios: ['credito', 'debito'], segmentos: ['identite', 'general'],
  medioTexto: 'Tarjeta de Crédito y Débito', tope: '$$15.000', vigencia: '05/11/26 al 31/12/26', exclusivo: false,
  legales: ['Aprovechá 15% de ahorro con tope mensual $15.000 en compras en Autoshop los jueves, viernes y sábados pagando con MODO desde app Supervielle. Monto mínimo de compra $80.000.'],
  cta: null,
};
const vino = {
  id: '6405116d-ec5d-492d-8f1a-5805fb39ff86', name: 'Alta Vista Wines con MODO', logo: null,
  rubro: { value: 'bodegas', label: 'Bodegas' }, oferta: '30% de ahorro y 3 cuotas sin interés',
  dias: ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'], tipos: ['ahorro', 'cuotas'], medios: ['credito'], segmentos: ['identite'],
  medioTexto: 'Tarjeta de Crédito', tope: '$$30.000', vigencia: '01/12/26 al 31/03/27', exclusivo: true,
  legales: ['$cf'], cta: null,
};
const LEGAL_LARGO = 'CFTEA: 0,00%. CARTERA CONSUMO. Banco Supervielle S.A. — compras con tarjetas de crédito Visa y Mastercard, a través de billeteras, excepto MODO. “Ñandú”.';

function html(cards) {
  const bytes = Buffer.byteLength(LEGAL_LARGO).toString(16);
  const rsc = `1:["$","div",null,{"filters":[],"cards":${JSON.stringify(cards)}}]\ncf:T${bytes},${LEGAL_LARGO}2:["$","p",null,{}]\n`;
  const mitad = Math.floor(rsc.length / 2); // el payload llega partido en varios push
  return `<html><body><script>self.__next_f.push([1,${JSON.stringify(rsc.slice(0, mitad))}])</script>`
    + `<script>self.__next_f.push([1,${JSON.stringify(rsc.slice(mitad))}])</script></body></html>`;
}

test('supervielle: info', () => {
  assert.equal(info.id, 'supervielle');
  assert.equal(info.entidad, 'supervielle');
  assert.ok(info.pausaMs >= 1000);
});

test('supervielle: utilidades', () => {
  assert.deepEqual(leerDias(['jue', 'lun']), [1, 4]);
  assert.deepEqual(leerDias(['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']), []);
  assert.deepEqual(leerVigencia('01/08/26 al 31/03/27'), { desde: '2026-08-01', hasta: '2027-03-31' });
  assert.equal(montoAR('$15.000'), 15000);
  assert.equal(montoAR('$2.500,50'), 2500.5);
  assert.equal(montoAR(null), null);
  assert.equal(resolverRSC('$$15.000', ''), '$15.000');
  assert.equal(resolverRSC('$undefined', ''), null);
  assert.equal(resolverRSC('texto', ''), 'texto');
});

test('supervielle: extrae tarjetas del payload RSC y resuelve legales', () => {
  const cards = extraerTarjetas(html([autoshopModo, vino]));
  assert.equal(cards.length, 2);
  assert.equal(cards[0].tope, '$15.000');
  assert.deepEqual(cards[1].legales, [LEGAL_LARGO]);
  assert.equal(extraerTarjetas('<html></html>'), null);
});

test('supervielle: convertir promo MODO con tope mensual', () => {
  const p = convertir(extraerTarjetas(html([autoshopModo]))[0]);
  assert.equal(p.id, 'supervielle:b701d45f-f31f-4c21-aa7e-66ffc8b98997');
  assert.equal(p.entidad, 'supervielle');
  assert.equal(p.fuente, 'supervielle');
  assert.equal(p.comercio, 'Autoshop');
  assert.equal(p.rubro, 'transporte');
  assert.equal(p.descuentoPct, 15);
  assert.equal(p.cuotas, null);
  assert.deepEqual(p.tope, { monto: 15000, frecuencia: 'Mensual' });
  assert.deepEqual(p.dias, [4, 5, 6]);
  assert.equal(p.desde, '2026-11-05');
  assert.equal(p.hasta, '2026-12-31');
  assert.deepEqual(p.medios, ['qr-modo', 'credito', 'debito']);
  assert.match(p.condiciones, /Monto mínimo de compra \$80\.000/);
  assert.equal(p.url, 'https://www.supervielle.com.ar/personas/beneficios');
});

test('supervielle: Identité, cuotas y legal largo', () => {
  const p = convertir(extraerTarjetas(html([vino]))[0]);
  assert.equal(p.comercio, 'Alta Vista Wines');
  assert.equal(p.rubro, 'gastronomia');
  assert.equal(p.descuentoPct, 30);
  assert.equal(p.cuotas, 3);
  assert.deepEqual(p.dias, []);
  assert.deepEqual(p.medios, ['qr-modo', 'credito', 'visa', 'mastercard']);
  assert.match(p.condiciones, /Exclusivo clientes Identité/);
  assert.ok(!/CFTEA/.test(p.condiciones), 'el legal largo no va a condiciones');
});
