import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  info, convertir, desdeRespuestas, aplanar, entidadDesdeTexto, fechaHasta, hastaEnLegal, leerTope, compraMinima,
  hashesDesdeJs, urlConsulta, HASHES,
} from '../src/fuentes/carrefour.js';

// Recortes reales del GraphQL de carrefour.com.ar (GetPromotions / GetBanks / GetCards, dic-2026).
const doc = (o) => ({ fields: Object.entries(o).map(([key, value]) => ({ key, value: String(value), __typename: 'BankPromotionField' })) });
const DIAS_NO = { monday: 'false', tuesday: 'false', wednesday: 'false', thursday: 'false', friday: 'false', saturday: 'false', sunday: 'false' };
const MP = 'b16eed64-2df2-11ec-82ac-12aeae09a3ef';

const mp15 = doc({
  id: '0c9b6cc3-9b6f-11ef-b37f-9e3aeda600bd', title: '15% de descuento SIN TOPE en tu compra. Acumulable con todas las promos.',
  sub_title: 'Exclusivo con dinero en cuenta. Mínimo de compra $20.000. Ver exclusiones en el legal', discount_percentage: '15',
  discounts_amount_installments: 'null', img_card: 'mercado-pago -1 (1) (1).webp', img_card_2: 'null',
  active_from: '2026-09-01T00:00:00+00:00', active_to: '2027-01-01T00:00:00+00:00', active: 'true', validText: 'Todos los jueves de Diciembre',
  hyper: 'true', market: 'true', ecommerce: 'false', express: 'true', maxi: 'false',
  legal: 'BENEFICIO VÁLIDO EXCLUSIVAMENTE EN LA REPÚBLICA ARGENTINA, HASTA EL 31/12/2026. PARA PAGOS REALIZADOS A TRAVÉS DEL SERVICIO DE PROCESAMIENTO DE PAGOS DE MERCADO PAGO ... A TRAVÉS DEL ESCANEO DEL CÓDIGO QR CON LA APP DE MERCADO PAGO LA “APP”, ELIGIENDO COMO MEDIO DE PAGO DINERO EN CUENTA. EL BENEFICIO CONSISTE ENUN 15% DE DESCUENTO, SIN TOPE DE REINTEGRO ... PROMOCIÓN NO VÁLIDA PARA COMPRAS EN CUOTAS CON TARJETAS DE CRÉDITO EMITIDAS EN EL EXTERIOR ...',
  ...DIAS_NO, thursday: 'true', idBank: MP, idCard: 'null',
});
const mpCuotas = doc({
  id: '03141397-1da7-4b15-9365-699cced2e41f', title: 'Hasta 3 cuotas sin interés. Pagando con QR.',
  sub_title: 'Exclusivo con tarjeta de crédito de Mercado Pago. En compras a partir de $150.000', discount_percentage: 'null',
  discounts_amount_installments: '3', img_card: 'mercado-pago -1.webp', active_from: '2026-09-01T00:00:00+00:00',
  active_to: '2027-01-01T00:00:00+00:00', active: 'true', validText: 'Todos los días de Diciembre',
  hyper: 'true', market: 'true', ecommerce: 'false', express: 'true', maxi: 'true',
  legal: 'BENEFICIO VÁLIDO EXCLUSIVAMENTE EN LA REPÚBLICA ARGENTINA HASTA EL 31/12/2026. 3 CUOTAS SIN INTERÉS VÁLIDO EN COMPRAS A PARTIR DE LOS $150.000 PAGANDO CON QR DE MERCADO PAGO ...',
  monday: 'true', tuesday: 'true', wednesday: 'true', thursday: 'true', friday: 'true', saturday: 'true', sunday: 'true', idBank: MP, idCard: 'null',
});
const modo = doc({
  id: '243cd19d-7639-413d-9e82-586ac0dbc156', title: '10% Acumulable pagando desde tu app', sub_title: 'tope 10.000 por banco por mes. Minimo compra: 20.000',
  discount_percentage: '10', discounts_amount_installments: 'null', img_card: 'logo-modo.jpg', active_from: '2026-12-23T00:00:00+00:00',
  active_to: '2026-12-31T00:00:00+00:00', active: 'true', validText: 'Miércoles 23 y 30 Diciembre',
  hyper: 'true', market: 'true', ecommerce: 'false', express: 'true', maxi: 'false',
  legal: 'PROMOCIÓN VÁLIDA EN ARGENTINA LOS DÍAS 23/12/2026 Y 30/12/2026 ... PLAY DIGITAL S.A. ... WWW.MODO.COM.AR/PROMOS',
  ...DIAS_NO, wednesday: 'true', idBank: 'null', idCard: 'null',
});
const patagonia = doc({
  id: '2be11499-17a0-4d3b-a35d-000000000000', title: '15% de Ahorro con tarjeta de débito y en un pago con tarjeta de credito Visa, Mastercard y Amex.',
  sub_title: 'Tope de devolución (POR MES Y POR CUENTA) $10.000 - Exclusivo para clientes con plan sueldo.', discount_percentage: '15',
  img_card: '-_Promo-bancaria_patagonia.webp', active_from: '2026-09-01T00:00:00+00:00', active_to: '2027-01-01T00:00:00+00:00', active: 'true',
  hyper: 'true', market: 'true', ecommerce: 'false', express: 'true', maxi: 'true', legal: 'TOPE DE REINTEGRO $15.000 ...',
  ...DIAS_NO, wednesday: 'true', idBank: '962da28b-7dae-11eb-82ac-02f0e64629af', idCard: '5a3c378c-7dad-11eb-82ac-0e9340244943',
});
const clubLN = doc({
  id: 'club', title: '15% de descuento con Club La Nación. ¡Sin Tope!', discount_percentage: '15', img_card: 'club_lanacion - 1.webp',
  active_from: '2026-09-01T00:00:00+00:00', active_to: '2027-01-01T00:00:00+00:00', active: 'true', ...DIAS_NO, monday: 'true',
  idBank: '6ff8cef9-c027-4f5f-bce6-dedf36c6a3be', idCard: 'null',
});
const cuentaDigital = doc({
  id: 'cd', title: '20% de descuento en un pago con Cuenta Digital de Carrefour Banco', discount_percentage: '20', img_card: 'Cuenta-Digital.webp',
  img_card_2: 'carrefour-banco.webp', active: 'true', active_to: '2027-01-01T00:00:00+00:00', ...DIAS_NO, thursday: 'true',
  idBank: 'null', idCard: 'c442ddb1-e72d-4151-81bd-984dc9d543fe',
});
const vieja = doc({
  id: 'vieja', title: '20% con Mercado Pago', discount_percentage: '20', img_card: 'mercado-pago.webp', active: 'true',
  active_from: '2026-05-01T00:00:00+00:00', active_to: '2026-06-01T00:00:00+00:00', ...DIAS_NO, idBank: MP,
});
const inactiva = doc({ id: 'off', title: '30% con Mercado Pago', discount_percentage: '30', active: 'false', idBank: MP });

const bancos = [
  doc({ id: MP, image: 'mercadopago_ok.png', name: 'Mercado Pago' }),
  doc({ id: '962da28b-7dae-11eb-82ac-02f0e64629af', image: 'patagonia.png', name: 'Patagonia' }),
  doc({ id: '6ff8cef9-c027-4f5f-bce6-dedf36c6a3be', image: 'club_lanacion.webp', name: 'Club La Nación' }),
];
const tarjetas = [
  doc({ id: '5a3c378c-7dad-11eb-82ac-0e9340244943', image: 'tarjeta-visa.png', name: 'Visa' }),
  doc({ id: 'c442ddb1-e72d-4151-81bd-984dc9d543fe', image: 'Cuenta-Digital.webp', name: 'Cuenta Digital' }),
];
const catalogos = {
  bancos: new Map(aplanar(bancos).map((d) => [d.id, d.name])),
  tarjetas: new Map(aplanar(tarjetas).map((d) => [d.id, d.name])),
};

test('carrefour: info', () => {
  assert.equal(info.id, 'carrefour');
  assert.equal(info.entidad, 'mercadopago');
  assert.ok(info.pausaMs >= 1000);
});

test('carrefour: aplanar convierte "null"/"true"/"false"', () => {
  const [x] = aplanar([mpCuotas]);
  assert.equal(x.discount_percentage, null);
  assert.equal(x.active, true);
  assert.equal(x.ecommerce, false);
  assert.equal(x.discounts_amount_installments, '3');
});

test('carrefour: entidad desde banco, logo o tarjeta', () => {
  assert.equal(entidadDesdeTexto('Mercado Pago'), 'mercadopago');
  assert.equal(entidadDesdeTexto(null, 'logo-modo.jpg'), 'modo');
  assert.equal(entidadDesdeTexto('Superville'), 'supervielle');
  assert.equal(entidadDesdeTexto('Santander_Rio'), 'santander');
  assert.equal(entidadDesdeTexto('Cuenta Dni'), 'provincia');
  assert.equal(entidadDesdeTexto('Tarjeta Naranja'), 'naranjax');
  assert.equal(entidadDesdeTexto('Club La Nación'), 'clublanacion');
  assert.equal(entidadDesdeTexto('Tarjeta_Standard_Master_Carrefour'), 'carrefour');
  assert.equal(entidadDesdeTexto('null', 'Visa'), null);
});

test('carrefour: fechas', () => {
  assert.equal(fechaHasta('2027-01-01T00:00:00+00:00'), '2026-12-31');
  assert.equal(fechaHasta('2026-12-27T23:59:00+00:00'), '2026-12-27');
  assert.equal(hastaEnLegal('VÁLIDO ... HASTA EL 31/12/2026. PARA'), '2026-12-31');
  assert.equal(hastaEnLegal('sin fecha'), null);
});

test('carrefour: tope y compra mínima', () => {
  assert.deepEqual(leerTope('tope 10.000 por banco por mes. Minimo compra: 20.000'), { monto: 10000, frecuencia: 'Mensual' });
  assert.deepEqual(leerTope('Tope de devolución (POR MES Y POR CUENTA) $10.000 - Exclusivo'), { monto: 10000, frecuencia: 'Mensual' });
  assert.deepEqual(leerTope('Tope de devolución por evento por cliente de $20.000.'), { monto: 20000, frecuencia: 'Por compra' });
  assert.deepEqual(leerTope('CON TOPE DE DESCUENTO DE $10.000 POR SEMANA, EXCLUSIVO'), { monto: 10000, frecuencia: 'Semanal' });
  assert.equal(leerTope('Sin tope'), null);
  assert.equal(compraMinima('tope 10.000 por banco por mes. Minimo compra: 20.000'), 20000);
  assert.equal(compraMinima('En compras a partir de $150.000'), 150000);
});

test('carrefour: 15% Mercado Pago con QR y dinero en cuenta', () => {
  const p = convertir(aplanar([mp15])[0], catalogos);
  assert.equal(p.id, 'carrefour:0c9b6cc3-9b6f-11ef-b37f-9e3aeda600bd');
  assert.equal(p.entidad, 'mercadopago');
  assert.equal(p.comercio, 'Carrefour');
  assert.equal(p.rubro, 'supermercados');
  assert.equal(p.descuentoPct, 15);
  assert.equal(p.cuotas, null);
  assert.equal(p.tope, null);
  assert.deepEqual(p.dias, [4]);
  assert.equal(p.desde, '2026-09-01');
  assert.equal(p.hasta, '2026-12-31');
  // "TARJETAS DE CRÉDITO EMITIDAS EN EL EXTERIOR" del legal es una exclusión: no es medio.
  assert.deepEqual(p.medios.sort(), ['dinero-en-cuenta', 'qr-mercadopago']);
  assert.match(p.condiciones, /Mínimo de compra \$20\.000/);
  assert.match(p.condiciones, /Válido en: Hipermercados, Market, Express\./);
  assert.equal(p.fuente, 'carrefour');
});

test('carrefour: 3 cuotas sin interés con la tarjeta de crédito Mercado Pago', () => {
  const p = convertir(aplanar([mpCuotas])[0], catalogos);
  assert.equal(p.entidad, 'mercadopago');
  assert.equal(p.descuentoPct, null);
  assert.equal(p.cuotas, 3);
  assert.deepEqual(p.dias, []);
  assert.deepEqual(p.medios.sort(), ['credito', 'qr-mercadopago']);
  assert.match(p.condiciones, /a partir de \$150\.000/);
});

test('carrefour: MODO por logo, con tope mensual', () => {
  const p = convertir(aplanar([modo])[0], catalogos);
  assert.equal(p.entidad, 'modo');
  assert.deepEqual(p.tope, { monto: 10000, frecuencia: 'Mensual' });
  assert.deepEqual(p.medios, ['qr-modo']);
  assert.equal(p.hasta, '2026-12-30');
  assert.deepEqual(p.dias, [3]);
});

test('carrefour: banco gana sobre la tarjeta (Patagonia + Visa) y el tope del subtítulo gana al del legal', () => {
  const p = convertir(aplanar([patagonia])[0], catalogos);
  assert.equal(p.entidad, 'patagonia');
  assert.deepEqual(p.tope, { monto: 10000, frecuencia: 'Mensual' });
  assert.ok(p.medios.includes('debito') && p.medios.includes('visa'));
});

test('carrefour: Club La Nación, Carrefour Banco, todos los medios y ANSES se guardan; inactivas no', () => {
  assert.equal(convertir(aplanar([clubLN])[0], catalogos).entidad, 'clublanacion');
  assert.equal(convertir(aplanar([cuentaDigital])[0], catalogos).entidad, 'carrefour');
  const todos = doc({ id: 't', title: '10% OFF Todos los Medios de Pago - EXCLUSIVO ONLINE', discount_percentage: '10', img_card: 'carrefour-banco-2.webp', img_card_2: 'visa.webp', active: 'true', ...DIAS_NO });
  assert.equal(convertir(aplanar([todos])[0], catalogos).entidad, 'todos');
  const anses = doc({ id: 'a', title: '10% de descuento si sos parte de Mi Carrefour y beneficiario de Anses', discount_percentage: '10', img_card: 'anses.webp', img_card_2: 'mi-carrefour.webp', active: 'true', ...DIAS_NO });
  assert.equal(convertir(aplanar([anses])[0], catalogos).entidad, 'anses');
  assert.equal(convertir(aplanar([inactiva])[0], catalogos), null);
});

test('carrefour: desdeRespuestas filtra vencidas e inactivas', () => {
  const logs = [];
  const r = desdeRespuestas(
    { promociones: [mp15, mpCuotas, modo, patagonia, clubLN, cuentaDigital, vieja, inactiva], bancos, tarjetas },
    { hoy: '2026-12-24', log: (m) => logs.push(m) },
  );
  assert.equal(r.completa, true);
  assert.deepEqual(r.promos.map((p) => p.entidad).sort(), ['carrefour', 'clublanacion', 'mercadopago', 'mercadopago', 'modo', 'patagonia']);
  assert.match(logs[0], /8 promos en la API, 6 vigentes/);
});

test('carrefour: url de consulta persistida y hashes desde el JS del bloque', () => {
  const u = new URL(urlConsulta('GetPromotions', HASHES.GetPromotions));
  assert.equal(u.hostname, 'www.carrefour.com.ar');
  assert.equal(u.pathname, '/_v/segment/graphql/v1');
  assert.equal(u.searchParams.get('operationName'), 'GetPromotions');
  assert.equal(JSON.parse(u.searchParams.get('extensions')).persistedQuery.sha256Hash, HASHES.GetPromotions);
  const js = 'query GetPromotions @context(sender: \\"valtech.carrefourar-bank-promotions@0.x\\") {\\n  bankPromotions @runtimeMeta(hash: \\"' + 'a'.repeat(64) + '\\") {';
  assert.deepEqual(hashesDesdeJs(js), { GetPromotions: 'a'.repeat(64) });
});
