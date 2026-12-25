import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerConReintentos } from '../src/actualizar.js';

/** fallas: cuántas veces falla cada banco antes de andar. */
async function correr(ids, fallas) {
  const leidos = []; const esperas = [];
  const quedan = await leerConReintentos(ids, async (id, reintento) => { leidos.push(reintento ? `${id}*` : id); return !(fallas[id]-- > 0); }, { pausa: async (ms) => { esperas.push(ms / 60_000); } });
  return { leidos, esperas, quedan };
}

test('reintentos: si no falla ninguno, no espera ni repite', async () => {
  assert.deepEqual(await correr(['a', 'b'], {}), { leidos: ['a', 'b'], esperas: [], quedan: [] });
});
test('reintentos: el que falla se lee de nuevo al final, solo él', async () => {
  assert.deepEqual(await correr(['a', 'coto', 'b'], { coto: 1 }), { leidos: ['a', 'coto', 'b', 'coto*'], esperas: [2], quedan: [] });
});
test('reintentos: a la segunda vuelta va solo el que sigue fallando, y después se rinde', async () => {
  assert.deepEqual(await correr(['a', 'b'], { a: 1, b: 9 }), { leidos: ['a', 'b', 'a*', 'b*', 'b*'], esperas: [2, 10], quedan: ['b'] });
});
