import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscar } from '../src/consulta.js';
import { sinCss } from '../src/texto.js';

const base = { entidad: 'nacion', comercio: 'Cabify', rubro: 'transporte', titulo: '100% de ahorro', descuentoPct: 100, cuotas: null, tope: null, dias: [], medios: [], desde: null, hasta: '2026-12-31', condiciones: '', url: null, fuente: 'nacion' };

test('sinCss: saca el CSS mezclado y respeta el texto normal', () => {
  assert.equal(sinCss('100% de ahorro y #pgr-tabs > div.x { font-size: 0; } #pgr::before { content: "Prepaga:"; }'), '100% de ahorro');
  assert.equal(sinCss('[class*="tabs_a"].extra, [class*="b"] img { display: none; } Viajá de 7 a 10'), 'Viajá de 7 a 10');
  assert.equal(sinCss('Ahorrá 20% con #BNA+ y sumá'), 'Ahorrá 20% con #BNA+ y sumá');
});

test('buscar: junta las promos que se verían iguales', () => {
  const r = buscar([{ ...base, id: 'nacion:1' }, { ...base, id: 'nacion:2' }, { ...base, id: 'nacion:3', descuentoPct: 50 }], { q: 'cabify', fecha: '2026-12-24' });
  assert.equal(r.total, 2);
  assert.equal(r.hoyTuyas, 2);
});
