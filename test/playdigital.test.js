import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANCOS, LECTORES, crearLector, convertirPara, esPrivada, medios } from '../src/fuentes/playdigital.js';

// Recortes reales de rewards-handler.playdigital.com.ar/slots (dic-2026), sin imágenes.
const fila = (...t) => t.map((text) => ({ text }));
const superUAA = {
  content: { row: fila('Super UAA', '20% de reintegro', 'Desde el 01/12 al 31/03', 'Exclusivo con ', '15000', 'Credicoop') },
  trigger_type: 'payment_promotion', payment_flow: 'instore',
  start_date: '2025-12-01T03:00:00.000Z', stop_date: '2027-07-01T02:59:59.999Z',
  days_of_week: 'V', title: 'RedBC - Super UAA',
  search_tags: '20,super,uaa,presencial,viernes,credicoop,diciembre,RedCredicoop',
  promo_id: '1916055c-5b91-45f7-8c1a-ee19377978b6', slug: '20-superuaa-credicoop-dic25', where: 'Super UAA',
  categories_whitelist: { categories: [{ map_category: 1, sub_categories: [43, 34] }] },
  debit_list: ['cabal'], credit_list: ['cabal'],
};
const changomas = {
  content: { row: fila('ChangoMás', '20% de reintegro', null, null, '25000', 'Bancos adheridos') },
  trigger_type: 'payment_promotion', payment_flow: 'instore,online,instore_nfc',
  start_date: '2026-11-01T03:00:00.000Z', stop_date: '2027-01-01T02:59:59.999Z',
  days_of_week: 'L', title: '20% en ChangoMás', search_tags: 'changomas,supermercado',
  promo_id: '6113e472-d532-4e74-8034-f69f81560e95', slug: 'changomas-noviembre26', where: '',
  categories_whitelist: { categories: [{ map_category: 1 }] },
  debit_list: ['cabal', 'maestro', 'master', 'visa'], credit_list: ['american_express', 'cabal', 'master', 'visa'],
};
const navidad = {
  content: { row: fila('Comercios Adheridos', '50% y hasta 3 cuotas sin interés', '', '', '50000', 'Banco de Corrientes') },
  trigger_type: 'payment_promotion', payment_flow: 'instore,online,instore_nfc',
  start_date: '2026-12-22T03:00:00.000Z', stop_date: '2027-01-01T02:59:59.999Z',
  days_of_week: 'MXJ', title: 'NAVIDAD SUPERMERCADOS', search_tags: 'supermercados,navidad',
  promo_id: '7cb56c05-9510-4f35-b2fe-fd88a156bff4', slug: '50off-3csi-bancodecorrientes-navidad-supermercados-dic26',
  where: 'Comercios adheridos', categories_whitelist: { categories: [{ map_category: 1 }] },
  debit_list: [], credit_list: ['master', 'visa'],
};
const knauf = {
  content: { row: fila('Comercios adheridos', 'Beneficio Corporativo', '', '', '20000', 'MODO') },
  payment_flow: 'instore', days_of_week: 'LMXJV', title: 'Beneficio Knauf', promo_id: 'x',
};

const banco = (id) => BANCOS.find((b) => b.id === id);

test('playdigital: un lector por banco con la interfaz de siempre', () => {
  assert.ok(BANCOS.length >= 15);
  for (const b of BANCOS) {
    assert.match(b.banco, /^[0-9a-f-]{36}$/);
    const l = LECTORES[b.id];
    assert.equal(l.info.id, b.id);
    assert.equal(l.info.entidad, b.id);
    assert.ok(l.info.pausaMs >= 1000);
    assert.equal(typeof l.leer, 'function');
    assert.equal(typeof l.convertir, 'function');
  }
  assert.equal(new Set(BANCOS.map((b) => b.id)).size, BANCOS.length);
  assert.equal(new Set(BANCOS.map((b) => b.banco)).size, BANCOS.length);
});

test('playdigital: promo propia del banco', () => {
  const p = LECTORES.credicoop.convertir(superUAA);
  assert.equal(p.id, 'credicoop:1916055c-5b91-45f7-8c1a-ee19377978b6');
  assert.equal(p.entidad, 'credicoop');
  assert.equal(p.fuente, 'credicoop');
  assert.equal(p.comercio, 'Super UAA');
  assert.equal(p.rubro, 'supermercados');
  assert.equal(p.descuentoPct, 20);
  assert.deepEqual(p.tope, { monto: 15000, frecuencia: null });
  assert.deepEqual(p.dias, [5]);
  assert.equal(p.desde, '2025-12-01');
  assert.equal(p.hasta, '2027-06-30');
  assert.deepEqual(p.medios, ['qr-modo', 'credito', 'debito', 'cabal']);
  assert.match(p.condiciones, /Exclusivo Credicoop\./);
  assert.match(p.condiciones, /app de Credicoop/);
  assert.match(p.condiciones, /Desde el 01\/12 al 31\/03/);
  assert.equal(p.url, 'https://www.modo.com.ar/promos/20-superuaa-credicoop-dic25');
  assert.equal(p.meta.general, false);
});

test('playdigital: promo general de MODO, mismo promo_id en dos bancos -> ids distintos', () => {
  const a = convertirPara(banco('icbc'), changomas);
  const b = convertirPara(banco('bancor'), changomas);
  assert.equal(a.id, 'icbc:6113e472-d532-4e74-8034-f69f81560e95');
  assert.equal(b.id, 'bancor:6113e472-d532-4e74-8034-f69f81560e95');
  assert.equal(b.entidad, 'bancor');
  assert.equal(a.meta.general, true);
  assert.doesNotMatch(a.condiciones, /Exclusivo/);
  assert.deepEqual(a.medios, ['qr-modo', 'nfc', 'online', 'credito', 'debito', 'visa', 'mastercard', 'amex', 'cabal']);
});

test('playdigital: comercio genérico usa el título; cuotas y varios días', () => {
  const p = LECTORES.corrientes.convertir(navidad);
  assert.equal(p.comercio, 'NAVIDAD SUPERMERCADOS');
  assert.equal(p.descuentoPct, 50);
  assert.equal(p.cuotas, 3);
  assert.deepEqual(p.dias, [2, 3, 4]);
  assert.equal(p.hasta, '2026-12-31');
  assert.match(p.condiciones, /Exclusivo Banco de Corrientes/);
});

test('playdigital: beneficios corporativos se descartan', () => {
  assert.equal(esPrivada(knauf), true);
  assert.equal(esPrivada(superUAA), false);
});

test('playdigital: medios sin listas', () => {
  assert.deepEqual(medios({ payment_flow: 'online' }), ['online']);
});

test('playdigital: leer() arma la URL del banco y filtra (sin red)', async () => {
  const original = globalThis.fetch;
  let pedida = '';
  globalThis.fetch = async (url) => {
    pedida = url;
    const cuerpo = { data: { cards: [superUAA, changomas, knauf] }, metadata: { pagination: { total_pages: 1, total_results: 3 } } };
    return { ok: true, status: 200, text: async () => JSON.stringify(cuerpo) };
  };
  try {
    const l = crearLector(banco('credicoop'));
    const r = await l.leer();
    assert.match(pedida, /banks=b59fbc01-420f-4d88-8d53-be17029bc4ba/);
    assert.equal(r.promos.length, 2);
    assert.equal(r.completa, true);
  } finally {
    globalThis.fetch = original;
  }
});
