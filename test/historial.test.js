import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ahorroDe, leerMontoGasto, nuevaCompra, recomendar, resumen, validarCompras } from '../public/historial.js';

const P = (comercio, rubro, extra = {}) => ({ id: comercio, comercio, rubro, entidadNombre: 'Galicia', descuentoPct: 20, tope: null, ...extra });
const C = (comercio, rubro, fecha = '2026-12-20', extra = {}) => ({ id: comercio + fecha, comercio, rubro, fecha, ...extra });

test('montos como los escribe la gente', () => {
  for (const [t, n] of [['12.500', 12500], ['12500', 12500], ['$ 12.500,50', 12500.5], ['1.234.567', 1234567], ['12500.5', 12500.5], ['12,500', 12500]]) assert.equal(leerMontoGasto(t), n, t);
  for (const t of ['', '0', 'mil', '-500', '99999999999', '<b>1</b>', null]) assert.equal(leerMontoGasto(t), null, String(t));
});

test('el ahorro respeta el tope y no se inventa', () => {
  assert.equal(ahorroDe(P('Coto', 'x'), 10000), 2000);
  assert.equal(ahorroDe(P('Coto', 'x', { tope: { monto: 1500 } }), 10000), 1500);
  assert.equal(ahorroDe(P('Coto', 'x', { descuentoPct: null }), 10000), null, 'solo cuotas');
  assert.equal(nuevaCompra(P('Coto', 'x'), { fecha: '2026-12-25' }).ahorro, null, 'sin monto');
});

test('lo guardado roto o tocado se descarta', () => {
  assert.deepEqual(validarCompras('hola'), []);
  assert.deepEqual(validarCompras(null), []);
  const v = validarCompras([null, 5, { id: 'a' }, C('Coto', 'supermercados', 'ayer'), C('Coto', 'supermercados', '2026-13-45'), C('Dia', 'supermercados', '2026-12-01', { monto: 'x', ahorro: -5, de: 'más' }), C('Vea', 'supermercados')]);
  assert.deepEqual(v.map((c) => c.comercio), ['Vea', 'Dia']);
  assert.equal(v[1].monto, null); assert.equal(v[1].ahorro, null); assert.ok(!('de' in v[1]));
  assert.equal(validarCompras(Array.from({ length: 900 }, (_, i) => C(`L${i}`, 'x'))).length, 500);
});

test('resumen del mes', () => {
  const r = resumen([C('Coto', 'x', '2026-12-02', { ahorro: 1000 }), C('Dia', 'x', '2026-12-03'), C('Vea', 'x', '2026-11-30', { ahorro: 500 })], '2026-12-25');
  assert.deepEqual(r, { compras: 3, delMes: 2, ahorroMes: 1000, ahorroTotal: 1500 });
});

test('recomienda el mismo lugar, después el mismo rubro, y nada si no hay historial', () => {
  const lista = [P('Nike', 'indumentaria'), P('Dia', 'supermercados'), P('COTO', 'supermercados'), P('Shell', 'combustible'), P('Raro', 'otros')];
  assert.deepEqual(recomendar(lista, { hoy: '2026-12-25' }), []);
  assert.deepEqual(recomendar(lista, { compras: [C('Coto', 'supermercados')], hoy: '2026-12-25' }).map((p) => p.comercio), ['COTO', 'Dia']);
  assert.deepEqual(recomendar(lista, { compras: [C('Otro', 'otros')], hoy: '2026-12-25' }), [], '"otros" no dice nada');
  const r = recomendar(lista, { compras: [C('X', 'combustible', '2026-06-01'), C('Y', 'indumentaria')], hoy: '2026-12-25' });
  assert.equal(r[0].comercio, 'Nike', 'lo reciente pesa más');
  const muchas = Array.from({ length: 40 }, (_, i) => P(`S${i}`, 'supermercados')).concat(P('Shell', 'combustible'));
  assert.ok(recomendar(muchas, { compras: [C('a', 'supermercados'), C('b', 'supermercados'), C('c', 'combustible')], hoy: '2026-12-25' }).some((p) => p.comercio === 'Shell'), 'no llena todo con un rubro');
  assert.deepEqual(recomendar(lista, { guardadas: [{ canal: 'x', titulo: 'oferta' }], hoy: '2026-12-25' }), []);
});
