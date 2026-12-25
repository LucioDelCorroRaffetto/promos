import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sincronizar } from '../src/sincronizar.js';
import { huella } from '../src/modelo.js';
import { detalleReciente } from '../src/fuentes/galicia.js';

const promo = (id, extra = {}) => {
  const p = { id, fuente: 'x', entidad: 'x', comercio: id, rubro: 'otros', titulo: '', descuentoPct: 10, cuotas: null, tope: null, dias: [], desde: null, hasta: '2027-01-31', medios: [], condiciones: '', url: '', ...extra };
  return { ...p, huella: huella(p) };
};
const op = { hoy: '2026-12-23', ahora: '2026-12-23T10:00:00Z', completa: true };

test('guardia: si la fuente trae menos de la mitad, no borra nada', () => {
  const actuales = Array.from({ length: 40 }, (_, i) => promo(`x:${i}`));
  const { promos, cambios } = sincronizar(actuales, 'x', [promo('x:0'), promo('x:nueva')], op);
  assert.equal(cambios.sospechosa, true);
  assert.equal(cambios.borradas.length, 0);
  assert.deepEqual(cambios.nuevas, ['x:nueva']);
  assert.equal(promos.length, 41);
});

test('guardia: cambio de mes normal (vencen muchas, entran nuevas) sí borra', () => {
  const actuales = [
    ...Array.from({ length: 30 }, (_, i) => promo(`x:v${i}`, { hasta: '2026-12-01' })), // ya vencidas
    ...Array.from({ length: 30 }, (_, i) => promo(`x:${i}`)),
  ];
  const leidas = Array.from({ length: 28 }, (_, i) => promo(`x:${i}`));
  const { cambios } = sincronizar(actuales, 'x', leidas, op);
  assert.equal(cambios.sospechosa, false);
  assert.equal(cambios.vencidas.length, 30);
  assert.equal(cambios.borradas.length, 2);
});

test('galicia: el detalle se vuelve a pedir a los 30 días', () => {
  const hoy = new Date('2026-12-23T12:00:00Z');
  assert.equal(detalleReciente('2026-12-10', hoy), true);
  assert.equal(detalleReciente('2026-11-20', hoy), false);
  assert.equal(detalleReciente(undefined, hoy), false);
});

test('lo tengo: MODO por banco nombrado o cualquier banco', async () => {
  const { loTengo } = await import('../src/consulta.js');
  const mios = new Set(['galicia']);
  assert.equal(loTengo({ entidad: 'galicia' }, mios), true);
  assert.equal(loTengo({ entidad: 'bbva' }, mios), false);
  assert.equal(loTengo({ entidad: 'modo', meta: { bancos: ['macro'] } }, mios), false);
  assert.equal(loTengo({ entidad: 'modo', meta: { bancos: ['galicia', 'macro'] } }, mios), true);
  assert.equal(loTengo({ entidad: 'modo', meta: { bancos: [] } }, mios), true);
  const deMacro = { entidad: 'modo', meta: { bancos: ['macro'] } };
  assert.equal(loTengo(deMacro, new Set(['modo', 'galicia'])), false); // tiene MODO, pero de otro banco
  assert.equal(loTengo(deMacro, new Set(['modo', 'macro'])), true);
  assert.equal(loTengo(deMacro, new Set(['modo'])), null); // no dijo de qué banco es
  assert.equal(loTengo(deMacro, new Set(['modo', 'uala'])), null);
  assert.equal(loTengo({ entidad: 'modo' }, new Set(['modo'])), true);
  assert.equal(loTengo({ entidad: 'modo' }, new Set(['binance'])), false);
  assert.equal(loTengo({ entidad: 'x' }, new Set()), null);
});

test('rubro: claves al principio de palabra, sin falsos positivos', async () => {
  const { inferirRubro } = await import('../src/modelo.js');
  assert.equal(inferirRubro('Transportes Lopez'), 'transporte');
  assert.equal(inferirRubro('Coderhouse'), 'otros');
  assert.equal(inferirRubro('Clases de español'), 'otros');
  assert.equal(inferirRubro('Petrobras'), 'combustible');
  assert.equal(inferirRubro('Supermercado Dia'), 'supermercados');
});
