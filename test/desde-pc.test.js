import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alDiaPorPC, cargarEntregas, entregaValida, soloArgentina } from '../src/desde-pc.js';
import { diagnosticar, esPorPais } from '../src/diagnostico.js';
import { fuentesPendientes } from '../src/actualizar.js';

const AVISO = '403 Este sitio solo está disponible desde Argentina. Ref. d7a37a99';
const AHORA = Date.parse('2026-12-28T17:00:00Z');
const e = (x) => ({ id: 'patagonia', leidaEl: '2026-12-28T16:00:00Z', completa: true, promos: [{ id: 'patagonia:1', fuente: 'patagonia' }], ...x });

test('país: reconoce el aviso y no lo confunde con otros rechazos', () => {
  assert.ok(esPorPais(AVISO));
  assert.ok(esPorPais('This content is not available in your country'));
  assert.ok(!esPorPais('Forbidden. You do not have permission to access this resource.'));
  assert.ok(!esPorPais('Banco líder en Argentina. Error interno'));
  const error = 'HTTP 403 en https://banco.test/';
  assert.equal(diagnosticar(error, { status: 403, cabeceras: {}, pagina: AVISO }).tipo, 'pais');
  assert.equal(diagnosticar(error, { status: 403, cabeceras: {}, pagina: 'Forbidden' }).tipo, 'rechazo');
});
test('país: solo se leen desde la PC los bancos con ese límite, no cualquier rechazo', () => {
  const f = { patagonia: { ok: false, diagnostico: { texto: AVISO } }, otro: { ok: true, pais: true }, bloqueado: { ok: false, diagnostico: { tipo: 'rechazo', texto: 'Forbidden' } }, macro: { ok: true } };
  assert.deepEqual(soloArgentina(f), ['patagonia', 'otro']);
  assert.deepEqual(fuentesPendientes({ patagonia: { ok: false, pais: true }, coto: { ok: false } }), ['coto']); // la nube no insiste
});
test('país: lo de la PC se usa una sola vez, y se descarta si es viejo, ajeno, vacío o del futuro', () => {
  const vale = (x, ultima = '2026-12-26T17:00:00Z') => entregaValida(e(x), 'patagonia', ultima, AHORA);
  assert.ok(vale());
  assert.ok(vale({}, null));
  assert.ok(!vale({}, '2026-12-28T16:00:00Z'));
  assert.ok(!vale({ id: 'macro' }));
  assert.ok(!vale({ promos: [] }));
  assert.ok(!vale({ promos: [{ id: 'macro:1', fuente: 'macro' }] }));
  assert.ok(!vale({ leidaEl: '2027-06-01T00:00:00Z' }));
  assert.ok(!vale({ leidaEl: 'ayer' }));
  assert.ok(!entregaValida(undefined, 'patagonia', null, AHORA));
  assert.deepEqual(cargarEntregas('no-existe'), {});
});
test('país: con una lectura reciente de la PC no cuenta como falla; si se corta, sí', () => {
  const f = (h, x) => ({ pais: true, ok: true, ultimaLecturaOk: new Date(AHORA - h * 3_600_000).toISOString(), ...x });
  assert.ok(alDiaPorPC(f(20), AHORA));
  assert.ok(!alDiaPorPC(f(40), AHORA));
  assert.ok(!alDiaPorPC(f(20, { ok: false }), AHORA));
  assert.ok(!alDiaPorPC(f(20, { pais: false }), AHORA));
});
