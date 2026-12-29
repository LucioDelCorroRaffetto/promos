import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anotar, horaAR, resumir, texto, tramo } from '../src/horarios.js';
import { fuentesLivianas, fuentesPendientes, sumarFalla } from '../src/actualizar.js';

const L = '2026-12-28T';
test('anotar: guarda entre qué lecturas apareció, y nada si no hubo nuevas o es la primera', () => {
  const r = anotar(undefined, { antes: L + '12:00:00Z', ahora: L + '15:00:00Z', nuevas: 4 });
  assert.deepEqual(r, [[L + '12:00:00Z', L + '15:00:00Z', 4]]);
  assert.equal(anotar(r, { antes: L + '15:00:00Z', ahora: L + '18:00:00Z', nuevas: 0 }).length, 1);
  assert.deepEqual(anotar([], { antes: null, ahora: L + '15:00:00Z', nuevas: 9 }), []);
  assert.deepEqual(anotar([], { antes: L + '12:00:00Z', ahora: L + '15:00:00Z', nuevas: 9, sospechosa: true }), []);
  assert.deepEqual(anotar('roto', { antes: L + '15:00:00Z', ahora: L + '15:00:00Z', nuevas: 9 }), []);
  assert.equal(anotar([['2026-09-01T10:00:00Z', '2026-09-01T12:00:00Z', 1], ...r], { antes: L + '15:00:00Z', ahora: L + '18:00:00Z', nuevas: 1 }).length, 2);
});

test('resumir: hora argentina, cada tanda pesa uno y sin hora si pasó demasiado', () => {
  assert.equal(horaAR(Date.parse(L + '03:00:00Z')), 0); assert.equal(horaAR(Date.parse(L + '02:59:00Z')), 23);
  const f = { macro: { apariciones: [[L + '01:30:00Z', L + '04:30:00Z', 400], ['2026-12-26T12:00:00Z', '2026-12-27T12:00:00Z', 5], ['x', 'y', 1]] }, coto: {}, nulo: null };
  const r = resumir(f);
  assert.equal(r.macro.tandas, 1); assert.equal(r.macro.sinHora, 1); assert.equal(r.coto, undefined);
  assert.ok(Math.abs(r.macro.horas.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.deepEqual(tramo(r.macro.horas), { desde: 22, hasta: 1, parte: tramo(r.macro.horas).parte });
  assert.equal(tramo(Array(24).fill(0)), null);
});

test('resumir: si el banco informa la hora de carga, se usa esa', () => {
  const p = (t) => ({ fuente: 'nacion', meta: { cargadaEl: t } });
  const r = resumir({ nacion: { apariciones: [[L + '01:00:00Z', L + '02:00:00Z', 1]] } }, [p(L + '17:10:00Z'), p(L + '18:40:00Z'), p('rota'), { fuente: 'nacion' }]);
  assert.equal(r.nacion.clase, 'exacta'); assert.equal(r.nacion.tandas, 2); assert.equal(r.nacion.horas[14], 1); assert.equal(r.nacion.horas[15], 1);
  assert.match(texto({}, [p(L + '17:10:00Z')]), /nacion/); assert.match(texto({}, []), /Todavía no hay/); assert.match(texto(undefined, []), /Todavía/);
});

test('livianas: solo las que anduvieron, completas y rápidas', () => {
  const f = (x) => ({ ok: true, completa: true, segundos: 2, ...x });
  assert.deepEqual(fuentesLivianas({ macro: f(), nacion: f(), galicia: f({ segundos: 464 }), coto: f({ ok: false }), modo: f({ completa: false }), roto: null }), ['macro']);
  assert.deepEqual(fuentesLivianas(undefined), []);
});

test('pendientes: las que fallaron se vuelven a probar, las lentas al final', () => {
  assert.deepEqual(fuentesPendientes({ coto: { ok: false, segundosOk: 3 }, patagonia: { ok: false }, eterno: { ok: false, segundosOk: 3000 }, macro: { ok: true }, roto: null }), ['patagonia', 'coto']);
  assert.deepEqual(fuentesPendientes({ bbva: { ok: false, segundosOk: 881 }, coto: { ok: false, segundosOk: 3 } }), ['coto', 'bbva']);
  assert.deepEqual(fuentesPendientes(undefined), []);
});

test('fallas: varias el mismo día (de Argentina) suman una', () => {
  const a = { ok: false, fallasSeguidas: 2, ultimaLectura: L + '04:00:00Z' };
  assert.equal(sumarFalla(a, L + '20:00:00Z'), 2);
  assert.equal(sumarFalla(a, '2026-12-29T03:30:00Z'), 3);
  assert.equal(sumarFalla({ ok: true, fallasSeguidas: 0, ultimaLectura: L + '04:00:00Z' }, L + '05:00:00Z'), 1);
  assert.equal(sumarFalla(undefined, L + '05:00:00Z'), 1);
});
