import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolver } from '../public/cuenta.js';

const nada = { bancos: [], compras: [], cobro: [] };
const local = { bancos: ['bbva'], compras: [6], cobro: [] };
const remoto = { bancos: ['galicia'], compras: [2], cobro: [5] };

test('cuenta: primera vez une, sin pisar lo guardado', () => {
  assert.deepEqual(resolver(local, remoto, { primeraVez: true }), { perfil: { bancos: ['galicia', 'bbva'], compras: [2], cobro: [5] }, subir: true });
  assert.deepEqual(resolver(nada, remoto, { primeraVez: true }), { perfil: remoto, subir: false });
});
test('cuenta: cuenta nueva sube lo local', () => {
  assert.deepEqual(resolver(local, null, { primeraVez: true }), { perfil: local, subir: true });
  assert.equal(resolver(nada, null, { primeraVez: true }).subir, false);
});
test('cuenta: al volver manda la cuenta, salvo cambios sin subir (aunque sea haber borrado todo)', () => {
  assert.deepEqual(resolver(local, remoto, { primeraVez: false, pendiente: false }), { perfil: remoto, subir: false });
  assert.deepEqual(resolver(nada, remoto, { primeraVez: false, pendiente: true }), { perfil: nada, subir: true });
});
