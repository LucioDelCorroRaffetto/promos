import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, promosDesdeRespuesta, diaCoto, leerCuotasCoto, vigenciaCoto, entidadCoto, info } from '../src/fuentes/coto.js';

// Recortes reales de getPromocionesMulticanal (dic-2026).
const dto = (x) => ({ '@class': 'atg.dto.backOffice.DtoPromocion', aplicaCompra: 'S', vigenciaDesde: null, vigenciaHasta: null, ...x });
const icbc = dto({
  id: '651', banco: 5, icono: 'logo_icbc_1.png', textoDescuento: '30% DE DESCUENTO', diasVigencia: 'Lunes', formaPago: 7,
  dias: [{ descripcion: 'Lunes', id: 2 }],
  descripcion: 'PLAN SUELDO En un pago con tarjetas de crédito Visa, Mastercard y Visa débito.',
  observacion: 'Tope de Reintegro de $20.000 por transacción. Aplican exclusiones. Ver legales.',
});
const naranja = dto({
  id: '668', banco: 76, icono: 'logo_naranjax2.png', textoDescuento: '30% DE DESCUENTO', diasVigencia: 'Martes', formaPago: 75,
  dias: [{ descripcion: 'Martes', id: 3 }],
  descripcion: 'En un pago con tarjeta de crédito Naranja X o tarjeta Débito Naranja X',
  observacion: 'Tope de reintegro $12.000 por semana para clientes adheridos.',
});
const nacionCuotas = dto({
  id: '677', banco: 25, icono: 'logo_nacion_d.png', textoDescuento: '20 CUOTAS SIN INTERÉS', diasVigencia: 'De Lunes a Domingo', formaPago: 7,
  dias: [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id })),
  descripcion: '15-18-20 cuotas sin interés con tarjetas de crédito Visa y Mastercard.',
  observacion: 'Productos seleccionados de Ferretería, Automotor, Muebles, Bazar. Vigencia del 01/12 al 31/12/2026.',
});
const modo = dto({
  id: '630', banco: 0, icono: 'logo_modo.png', textoDescuento: '25% DE DESCUENTO', diasVigencia: 'Martes', formaPago: 7,
  dias: [{ id: 3 }], descripcion: 'Exclusivo en sucursales. Pagando con QR desde la app de tu banco o app MODO.',
  observacion: 'Sin tope de reintegro. Aplica para compras presenciales en un pago.',
});
const mp = dto({ id: '652', banco: 0, icono: 'logo_mercadopago.png', textoDescuento: '25% DE DESCUENTO', dias: [{ id: 6 }], descripcion: 'Exclusivo en sucursales. Utilizando todos los medios de pago dentro de la app de Mercado Pago', observacion: 'Sin tope de reintegro.' });
const jubilados = dto({ id: '649', banco: 0, icono: 'logo_jubiladosypensionados.png', textoDescuento: '15% DE DESCUENTO', dias: [{ id: 5 }], descripcion: 'Exclusivo en sucursales. En un pago con todos los medios de pago', observacion: 'Para todos los jubilados y pensionados.' });

test('coto: info', () => {
  assert.equal(info.id, 'coto');
  assert.ok(info.pausaMs >= 1000);
});

test('coto: días de la API (1 = domingo) -> 1 = lunes', () => {
  assert.equal(diaCoto(1), 7);
  assert.equal(diaCoto(2), 1);
  assert.equal(diaCoto(7), 6);
});

test('coto: cuotas y vigencia', () => {
  assert.equal(leerCuotasCoto('20 CUOTAS SIN INTERÉS'), 20);
  assert.equal(leerCuotasCoto('', '3-6-9-12-18 cuotas sin interés con Cabal'), 18);
  assert.equal(leerCuotasCoto('30% DE DESCUENTO'), null);
  assert.deepEqual(vigenciaCoto('Vigencia del 01/12 al 31/12/2026'), { desde: '2026-12-01', hasta: '2026-12-31' });
  assert.deepEqual(vigenciaCoto('Vigencia del 15/12 al 15/01/2027'), { desde: '2026-12-15', hasta: '2027-01-15' });
  assert.deepEqual(vigenciaCoto('Sin tope'), { desde: null, hasta: null });
});

test('coto: entidad por logo', () => {
  assert.equal(entidadCoto(icbc), 'icbc');
  assert.equal(entidadCoto(naranja), 'naranjax');
  assert.equal(entidadCoto(nacionCuotas), 'nacion');
  assert.equal(entidadCoto(modo), 'modo');
  assert.equal(entidadCoto(mp), 'mercadopago');
  assert.equal(entidadCoto(jubilados), 'todos');
  assert.equal(entidadCoto({ icono: 'logo_columbia_1.png' }), 'columbia');
  assert.equal(entidadCoto({ icono: 'logo_beneficios_anses.png' }), 'anses');
  assert.equal(entidadCoto({ icono: 'logo_comunidad.png' }), 'coto');
  assert.equal(entidadCoto({ icono: 'logo_ciudadania_portena.png' }), 'tarjetaba');
});

test('coto: convierte un descuento con tope', () => {
  const p = convertir(icbc, 'digital');
  assert.equal(p.id, 'coto:d651');
  assert.equal(p.entidad, 'icbc');
  assert.equal(p.comercio, 'Coto Digital');
  assert.equal(p.rubro, 'supermercados');
  assert.equal(p.descuentoPct, 30);
  assert.equal(p.cuotas, null);
  assert.deepEqual(p.tope, { monto: 20000, frecuencia: 'Por compra' });
  assert.deepEqual(p.dias, [1]);
  assert.ok(p.medios.includes('credito') && p.medios.includes('online') && p.medios.includes('visa'));
  assert.equal(p.fuente, 'coto');
  assert.match(p.titulo, /^30% de descuento · PLAN SUELDO/);
});

test('coto: tope semanal, cuotas en electro, MODO y sin tope', () => {
  assert.deepEqual(convertir(naranja, 'sucursal').tope, { monto: 12000, frecuencia: 'Semanal' });
  const c = convertir(nacionCuotas, 'sucursal');
  assert.equal(c.id, 'coto:s677');
  assert.equal(c.cuotas, 20);
  assert.equal(c.descuentoPct, null);
  assert.equal(c.rubro, 'hogar');
  assert.deepEqual(c.dias, []);
  assert.equal(c.hasta, '2026-12-31');
  assert.ok(c.medios.includes('presencial'));
  const m = convertir(modo, 'sucursal');
  assert.equal(m.tope, null);
  assert.ok(m.medios.includes('qr-modo'));
  assert.match(convertir(jubilados, 'sucursal').condiciones, /jubilados/);
});

test('coto: respuesta completa, descarta vencidas', () => {
  const j = { codigoError: '0', result: { promocionesDigitales: [icbc, nacionCuotas], promocionesSucursalesFisicas: [modo, mp] } };
  assert.equal(promosDesdeRespuesta(j, '2026-12-24').length, 4);
  assert.equal(promosDesdeRespuesta(j, '2027-01-05').length, 3); // la de cuotas vence el 31/12
  assert.throws(() => promosDesdeRespuesta({ codigoError: '1', result: null }), /Coto/);
});
