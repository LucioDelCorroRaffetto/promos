import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, aplicarDetalle, leerDias, leerTope, leerMedios, busqueda, info } from '../src/fuentes/ciudad.js';

// Recortes reales de /beneficios_rest/beneficios/busqueda y /beneficios_rest/beneficios/<id> (dic-2026).
const farma = {
  id: 16036, descuento: 10, comercio_nombre: 'Farmaonline', cuotas: 6, descuentoAdicionalDescripcion: '', descAdicional: 'N',
  promoDosPorUno: 'N', comercio_id: 842, dias: 'LMMJVSD', todos_dias: true, sin_tope: false, tipo_cliente: 'PERSONA',
  resumen: 'Todos los días aprovechá hasta 6 cuotas sin interés y 10% de descuento pagando con QR MODO a través de App Ciudad o Buepp con tarjetas de crédito, para compras en la tienda online. Tope: $10.000 por transacción.',
  medios_pago: [{ id: 8, nombre: 'APP CIUDAD', credito: 'N' }, { id: 7, nombre: 'BUEPP', credito: 'N' }],
  rubroId: 2, aplica_tienda_online: true,
};
const libreria = {
  id: 15990, descuento: 20, comercio_nombre: 'Cebra', cuotas: 3, descuentoAdicionalDescripcion: 'MODO', descAdicional: 'N', promoDosPorUno: 'N',
  dias: '----V--', todos_dias: false, sin_tope: false,
  resumen: '20% de descuento y 3 cuotas sin interés para compras realizadas los días viernes con tarjetas de crédito Visa o Mastercard de Banco Ciudad y tarjetas de débito Maestro y Visa Débito, escaneando exclusivamente el QR de MODO, desde Buepp, App Ciudad o Modo, con tope de reintegro de $15.000 mensual por cliente.',
  medios_pago: [{ id: 1, nombre: 'VISA', credito: 'S' }, { id: 4, nombre: 'MASTERCARD', credito: 'S' }, { id: 3, nombre: 'MAESTRO', credito: 'N' }, { id: 5, nombre: 'VISA DEBITO', credito: 'N' }],
  rubroId: 1188, aplica_tienda_online: false,
};
const rubros = new Map([[2, 'Cuidado personal'], [1188, 'Librerías y Jugueterías']]);

test('ciudad: info y cuerpo de la búsqueda', () => {
  assert.equal(info.id, 'ciudad');
  assert.ok(info.pausaMs >= 1000);
  const b = busqueda(3);
  assert.equal(b.numero_pagina, 3);
  assert.equal(b.zona, null); // con zona "" o 0 la API responde "servicio no disponible"
});

test('ciudad: días', () => {
  assert.deepEqual(leerDias(farma), []);
  assert.deepEqual(leerDias(libreria), [5]);
  assert.deepEqual(leerDias({ dias: '--M----' }), [3]);
  assert.deepEqual(leerDias({ dias: '------D' }), [7]);
  assert.deepEqual(leerDias({ dias: 'LM-J-S-' }), [1, 2, 4, 6]);
});

test('ciudad: tope desde el resumen', () => {
  assert.deepEqual(leerTope(farma.resumen), { monto: 10000, frecuencia: 'Por compra' });
  assert.deepEqual(leerTope(libreria.resumen), { monto: 15000, frecuencia: 'Mensual' });
  assert.deepEqual(leerTope('Tope mensual: $20.000 por cliente'), { monto: 20000, frecuencia: 'Mensual' });
  assert.equal(leerTope('Sin tope de reintegro'), null);
});

test('ciudad: medios', () => {
  const m = leerMedios(libreria);
  for (const x of ['visa', 'mastercard', 'credito', 'debito', 'maestro', 'qr-modo']) assert.ok(m.includes(x), x);
  const f = leerMedios(farma);
  for (const x of ['buepp', 'app-ciudad', 'qr-modo', 'credito']) assert.ok(f.includes(x), x);
});

test('ciudad: convertir + detalle', () => {
  const p = convertir(farma, rubros);
  assert.equal(p.id, 'ciudad:16036');
  assert.equal(p.entidad, 'ciudad');
  assert.equal(p.fuente, 'ciudad');
  assert.equal(p.comercio, 'Farmaonline');
  assert.equal(p.rubro, 'farmacia');
  assert.equal(p.titulo, '10% de descuento + 6 cuotas sin interés');
  assert.equal(p.descuentoPct, 10);
  assert.equal(p.cuotas, 6);
  assert.deepEqual(p.dias, []);
  assert.equal(p.desde, null);
  assert.match(p.condiciones, /Aplica en tienda online\.$/);
  assert.equal(p.url, 'https://www.bancociudad.com.ar/beneficios/detalle/16036');
  assert.equal(p.meta.detalle, false);

  const d = aplicarDetalle(p, { beneficio: { fechaDesde: '2026-11-01T03:00:00.000+00:00', fechaHasta: '2026-12-31T03:00:00.000+00:00', nombreRubro: 'Cuidado personal' } });
  assert.equal(d.desde, '2026-11-01');
  assert.equal(d.hasta, '2026-12-31');
  assert.equal(d.meta.detalle, true);
  assert.equal(d.meta.listaHuella, p.meta.listaHuella);
});

test('ciudad: adicional MODO en el título, rubro por categoría del banco', () => {
  const p = convertir(libreria, rubros);
  assert.equal(p.titulo, '20% de descuento + 3 cuotas sin interés (adicional MODO)');
  assert.equal(p.rubro, 'educacion');
  assert.deepEqual(p.dias, [5]);
  assert.equal(convertir({ ...libreria, sin_tope: true }, rubros).tope, null);
  assert.equal(convertir({ ...libreria, promoDosPorUno: 'S', descuento: 0, cuotas: 0 }).titulo, '2x1 (adicional MODO)');
});
