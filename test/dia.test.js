import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tarjetasDesdeHtml, promosDesdeHtml, convertir, porcentaje, cuotas, vigencia, tope, entidades, info } from '../src/fuentes/dia.js';

// Recortes reales del bloque "cards" de la página de medios de pago de Día (dic-2026), legales acortados.
const dias = (activos) => Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d, i) => [d, activos.includes(i + 1)]));
const card = (x) => ({ active: true, availableOn: { online: true, store: true, all: true }, daysToShow: { ...dias([]), all: true }, ...x });

const columbia = card({
  __editorItemTitle: 'Columbia 20% de reintegro', associatedBanks: [{ __editorItemTitle: 'Banco Columbia' }, { __editorItemTitle: 'Banco Columbia' }],
  daysToShow: dias([1, 5]),
  terms: 'CARTERA DE CONSUMO.VIGENCIA DESDE EL 01/10/2026 HASTA EL 31/03/2027 AMBAS FECHAS INCLUSIVE. PARA COMPRAS REALIZADAS ÚNICAMENTE LOS DIAS LUNES Y VIERNES ... CON LAS TARJETAS DE CREDITO VISA Y MASTERCARD EMITIDAS POR BANCO COLUMBIA. 20% DE AHORRO EN COMPRAS EN UN PAGO, TOPE DE REINTEGRO $10.000 (DIEZ MIL PESOS) POR TRANSACCION.',
});
const credicoop = card({
  __editorItemTitle: 'Crediccop', associatedBanks: [{ __editorItemTitle: 'Modo' }, { __editorItemTitle: 'Credicoop' }], daysToShow: dias([3]),
  terms: 'CARTERA DE CONSUMO. PROMOCIÓN VÁLIDA ... ESCANEANDO EL QR DE MODO Y ABONANDO A TRAVÉS DE LA APP BANCA CREDICOOP O MODO CON TARJETAS CABAL CREDICOOP. VIGENTE LOS MIÉRCOLES DE OCTUBRE, NOVIEMBRE Y DICIEMBRE DE 2026. EJEMPLO: EN UN CONSUMO DE $60.000 RECIBIRÁ UN REINTEGRO DE $15.000 (TOPE MÁXIMO POR USUARIO POR MIÉRCOLES).',
});
const tc = card({
  __editorItemTitle: '3CSI TC', associatedBanks: ['Visa', 'Master Card', 'Cabal', 'American Express', 'Visa'].map((b) => ({ __editorItemTitle: b })), daysToShow: dias([6]),
  terms: 'CARTERA DE CONSUMO. PROMOCIÓN VÁLIDA PARA TODOS LOS DÍAS SÁBADO DEL 01/01/2026 AL 31/12/2026 EN TODAS LAS TIENDAS DIA. PLAN 3 CUOTAS SIN INTERÉS CON LAS TARJETAS VISA, MASTERCARD, AMERICAN EXPRESS Y CABAL.',
});
const naranja25 = card({
  __editorItemTitle: 'Naranja 25%', associatedBanks: [{ __editorItemTitle: 'Naranja' }], daysToShow: dias([2]),
  terms: 'PROMOCIÓN VÁLIDA LOS DÍAS MARTES DE LOS MESES DE NOVIEMBRE Y DICIEMBRE DE 2026 ... (1) PLAN INICIAL: 20% DE REINTEGRO CON TOPE DE $3.000 POR SEMANA; (2) PLAN INTERMEDIO: 25% DE REINTEGRO CON TOPE DE $9.500 POR SEMANA; (3) PLAN ALTO: 30% CON TOPE DE $12.000 POR SEMANA.',
});
const naranjaZ = card({
  __editorItemTitle: 'Naranja Z lunes', associatedBanks: [{ __editorItemTitle: 'Naranja' }], availableOn: { online: true, store: false, all: true }, daysToShow: dias([1]),
  terms: 'BENEFICIO VÁLIDO PARA TITULARES ... COSTO FINANCIERO TOTAL (CFT) 0% TASA EFECTIVA ANUAL (TEA) 0% TASA NOMINAL ANUAL (TNA) 0%. 20% DE DESCUENTO. VÁLIDO 14, 21 Y  28 DE DICIEMBRE DEL 2026.',
});
const dni = card({
  __editorItemTitle: 'Cuenta DNI 5%', associatedBanks: [{ __editorItemTitle: 'Cuenta DNI' }], availableOn: { online: false, store: true, all: true }, daysToShow: dias([1]),
  terms: '(*) PROMOCIÓN VÁLIDA LOS LUNES DE DICIEMBRE 2026 EN LOCALES “DÍA%” ADHERIDOS. BENEFICIO EXCLUSIVO PARA JUBILADOS QUE HAYAN PERCIBIDO SU HABER ENTRE EL 1° Y EL 30 DE NOVIEMBRE DEL 2026. SE OTORGARÁ UN 5% DE REINTEGRO ADICIONAL, CON UN TOPE DE REINTEGRO UNIFICADO DE $5.000 POR PERSONA Y POR SEMANA.',
});
const provinciaSinBanco = card({
  __editorItemTitle: 'Banco Provincia', associatedBanks: [{ __editorItemTitle: '' }], daysToShow: dias([6]),
  terms: '(*) CFTNA: 0,00% ... PROMOCIÓN VÁLIDA LOS SABADOS 19 Y 26 DE DICIEMBRE DEL 2026. BENEFICIO DE 25% DE REINTEGRO PARA COMPRAS EN UN PAGO CON TARJETAS DE CRÉDITO VISA Y MASTERCARD. TOPE DE REINTEGRO $20.000 POR TRANSACCIÓN.',
});
const vieja = card({ __editorItemTitle: 'Columbia 20% de reintegro', associatedBanks: [{ __editorItemTitle: 'Banco Columbia' }], terms: 'VIGENCIA DESDE EL 01/04/2026 HASTA EL 30/09/2026. 20% DE AHORRO.' });
const inactiva = card({ __editorItemTitle: 'Prex', active: false, associatedBanks: [{ __editorItemTitle: 'Prex' }], terms: '10% DE REINTEGRO' });

// Página: el bloque viejo en "props" y el vigente en "content" (como en el render de VTEX).
const html = `<script>{"x":{"props":{"bankTabText":"Ver por banco","cards":${JSON.stringify([vieja])}},`
  + `"content":{"dayTabText":"Ver por día","cards":${JSON.stringify([columbia, credicoop, tc, naranja25, naranjaZ, dni, provinciaSinBanco, inactiva])}}}}</script>`;

test('dia: info', () => {
  assert.equal(info.id, 'dia');
  assert.ok(info.pausaMs >= 1000);
});

test('dia: usa el bloque de "content", no el de "props"', () => {
  const t = tarjetasDesdeHtml(html);
  assert.equal(t.length, 8);
  assert.ok(!t.some((c) => /30\/09\/2026/.test(c.terms)));
  assert.throws(() => tarjetasDesdeHtml('<html></html>'), /cards/);
});

test('dia: porcentaje, cuotas, vigencia y tope desde los legales', () => {
  assert.equal(porcentaje('Naranja Z lunes', naranjaZ.terms), 20); // ignora CFT/TEA/TNA 0%
  assert.equal(porcentaje('Crediccop', credicoop.terms), 25); // del ejemplo $60.000 -> $15.000
  assert.equal(porcentaje('', 'BONIFICACIÓN DEL CUARENTA POR CIENTO (40,00%) SOBRE EL MONTO'), 40);
  assert.equal(cuotas('3CSI TC', ''), 3);
  assert.equal(cuotas('Sidecreer', 'DE 2 A 3 CUOTAS SIN INTERÉS'), 3);
  assert.deepEqual(vigencia(columbia.terms), { desde: '2026-10-01', hasta: '2027-03-31' });
  assert.deepEqual(vigencia(credicoop.terms), { desde: '2026-10-01', hasta: '2026-12-31' });
  assert.deepEqual(vigencia(naranjaZ.terms), { desde: null, hasta: '2026-12-28' });
  assert.deepEqual(vigencia(dni.terms), { desde: '2026-12-01', hasta: '2026-12-31' });
  assert.deepEqual(vigencia('los jueves 19/11/2.026 y 03/12/2.026'), { desde: '2026-11-19', hasta: '2026-12-03' });
  assert.deepEqual(tope(naranja25.terms, 25), { monto: 9500, frecuencia: 'Semanal' });
  assert.deepEqual(tope(columbia.terms, 20), { monto: 10000, frecuencia: 'Por compra' });
  assert.equal(tope('20% DE REINTEGRO, SIN TOPE. ADICIONAL 30% CON TOPE DE $20.000', 20), null);
});

test('dia: entidades (MODO + banco = el banco pagando con MODO)', () => {
  assert.deepEqual(entidades(credicoop), { ids: ['credicoop'], conModo: true });
  assert.deepEqual(new Set(entidades(tc).ids), new Set(['visa', 'mastercard', 'cabal', 'amex']));
  assert.deepEqual(entidades(provinciaSinBanco).ids, ['provincia']);
  assert.deepEqual(entidades(dni).ids, ['provincia']);
});

test('dia: convierte una tarjeta', () => {
  const [p] = convertir(columbia);
  assert.equal(p.id, 'dia:columbia-20-de-reintegro');
  assert.equal(p.entidad, 'columbia');
  assert.equal(p.comercio, 'Día');
  assert.equal(p.rubro, 'supermercados');
  assert.equal(p.descuentoPct, 20);
  assert.deepEqual(p.dias, [1, 5]);
  assert.deepEqual(p.tope, { monto: 10000, frecuencia: 'Por compra' });
  assert.ok(p.medios.includes('online') && p.medios.includes('presencial') && p.medios.includes('credito'));
  assert.equal(p.fuente, 'dia');
  const [c] = convertir(credicoop);
  assert.ok(c.medios.includes('qr-modo'));
  const multi = convertir(tc);
  assert.equal(multi.length, 4);
  assert.ok(multi.every((x) => x.cuotas === 3 && x.id.startsWith('dia:3csi-tc-')));
  assert.match(convertir(naranjaZ)[0].titulo, /\(online\)/);
});

test('dia: página completa, sin inactivas ni vencidas', () => {
  const ps = promosDesdeHtml(html, '2026-12-24');
  assert.ok(!ps.some((p) => p.entidad === 'prex'));
  assert.equal(new Set(ps.map((p) => p.id)).size, ps.length);
  assert.equal(ps.length, 4 + 6); // 3CSI son 4 promos
  assert.equal(promosDesdeHtml(html, '2027-01-02').length, 1); // solo Columbia sigue vigente
});
