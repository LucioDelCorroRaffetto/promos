import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, convertirComercio, leerDias, leerTope, info } from '../src/fuentes/naranjax.js';
import { idEstable } from '../public/historial.js';

// Recortes reales de /promotions-site-bff/api/binder/filter (dic-2026), sin imágenes.
const changomas = {
  commerceName: 'Changomas',
  id: 'accc2ebb-96ed-48fd-884c-ed381792ac0f',
  title: 'Hasta 25% off y 18 cuotas cero interés',
  category: { sectorId: 550, name: 'Supermercados', id: 101, subcategory: { name: 'Hipermercados', id: '3', key: 'HIPERMERCADOS' }, key: 'SUPERMERCADOS' },
  url: 'changomas',
  tags: [
    { description: 'Reintegro en el resumen de tu tarjeta', type: 'accreditation' },
    { description: '$ 9.500, por persona, por semana', type: 'refund' },
    { visible: true, description: 'Exclusiva Turbo', type: 'ephemeris' },
    { description: 'Días seleccionados', type: 'days' },
  ],
  fullUrl: 'https://www.naranjax.com/promociones/SUPERMERCADOS/HIPERMERCADOS/changomas_comercio',
  plans: [
    {
      paymentMethods: ['credito'], ephemeris: null, title: 'Hasta 18 cuotas cero interés', captureMethods: [], status: 'CURRENT',
      days: { dateTo: '31/12/2026', weekdaysApplied: [6, 7, 1, 2, 3, 4, 5], type: 2, dateFrom: '19/12/2026', daysApplied: [] },
    },
    {
      paymentMethods: ['debito', 'credito'], title: '25% off', captureMethods: [], status: 'CURRENT',
      ephemeris: { code: 16, visible: true, description: 'Exclusiva Turbo', url: 'exclusiva-turbo' },
      days: { dateTo: '31/12/2026', weekdaysApplied: [2], dateFrom: '01/12/2026', daysApplied: [], type: 2 },
    },
    {
      paymentMethods: ['credito'], ephemeris: null, title: 'Plan Zeta cero interés', captureMethods: [], status: 'CURRENT',
      days: { dateTo: '31/03/2027', weekdaysApplied: [2, 3, 4, 5, 6, 7, 1], type: 2, dateFrom: '01/12/2026', daysApplied: [] },
    },
  ],
};

const qrTransporte = {
  commerceName: 'QR Transporte',
  id: '3a2fc124-589b-47f7-8885-af9baeff03ac',
  title: '50% off',
  category: { sectorId: 120, name: 'Transportes', id: 120, key: 'TRANSPORTES' },
  url: 'qr_transporte',
  tags: [
    { description: 'Online para todo el país', type: 'online' },
    { description: 'Todos los días', type: 'days' },
    { description: 'Reintegro inmediato en tu cuenta', type: 'accreditation' },
    { description: '$ 5.000, por persona, por mes', type: 'refund' },
  ],
  fullUrl: 'https://www.naranjax.com/promociones/TRANSPORTES/qr_transporte/50_off-50_de_descuento-C',
  plans: [{
    paymentMethods: ['dinero'], ephemeris: null, title: '50% off', status: 'CURRENT',
    captureMethods: [{ extra: { name: 'Naranja X' }, key: 'app' }],
    days: { dateTo: '31/12/2026', weekdaysApplied: [1, 2, 3, 4, 5, 6, 7], dateFrom: '01/10/2026', daysApplied: [], type: 2 },
  }],
};

test('naranjax: info', () => {
  assert.equal(info.id, 'naranjax');
  assert.equal(info.entidad, 'naranjax');
  assert.ok(info.pausaMs >= 1000);
});

test('naranjax: tope', () => {
  assert.deepEqual(leerTope('$ 9.500, por persona, por semana'), { monto: 9500, frecuencia: 'Semanal' });
  assert.deepEqual(leerTope('$ 20.000, por transacción'), { monto: 20000, frecuencia: 'Por compra' });
  assert.deepEqual(leerTope('$ 5.000, por persona, por mes'), { monto: 5000, frecuencia: 'Mensual' });
  assert.equal(leerTope('Sin tope'), null);
  assert.equal(leerTope(''), null);
});

test('naranjax: días', () => {
  assert.deepEqual(leerDias(changomas.plans[0]), []);
  assert.deepEqual(leerDias(changomas.plans[1]), [2]);
  assert.deepEqual(leerDias({ days: { weekdaysApplied: [7, 6] } }), [6, 7]);
  assert.deepEqual(leerDias({}), []);
});

test('naranjax: un comercio con tres planes -> tres promos', () => {
  const ps = convertirComercio(changomas);
  assert.equal(ps.length, 3);
  assert.equal(new Set(ps.map((p) => p.id)).size, 3);
  for (const p of ps) {
    assert.match(p.id, /^naranjax:[a-z0-9%.~_-]+-[0-9a-f]{10}$/i);
    assert.equal(p.comercio, 'Changomas');
    assert.equal(p.rubro, 'supermercados');
    assert.equal(p.entidad, 'naranjax');
    assert.equal(p.fuente, 'naranjax');
    assert.equal(p.url, changomas.fullUrl);
  }
  const [cuotas, desc, zeta] = ps;
  assert.equal(cuotas.cuotas, 18);
  assert.equal(cuotas.descuentoPct, null);
  assert.equal(cuotas.tope, null); // el tope es del descuento, no de las cuotas
  assert.equal(cuotas.desde, '2026-12-19');
  assert.equal(cuotas.hasta, '2026-12-31');
  assert.deepEqual(cuotas.medios, ['credito']);

  assert.equal(desc.descuentoPct, 25);
  assert.deepEqual(desc.tope, { monto: 9500, frecuencia: 'Semanal' });
  assert.deepEqual(desc.dias, [2]);
  assert.deepEqual(desc.medios.sort(), ['credito', 'debito']);
  assert.match(desc.condiciones, /^Campaña: Exclusiva Turbo\. Tope: \$ 9\.500, por persona, por semana\. Reintegro en el resumen de tu tarjeta\.$/);

  assert.equal(zeta.cuotas, 3); // Plan Zeta = 3 cuotas cero interés
  assert.equal(zeta.hasta, '2027-03-31');
});

test('naranjax: el id del plan es estable aunque cambie la vigencia', () => {
  const a = convertir(changomas, changomas.plans[1]);
  const b = convertir(changomas, { ...changomas.plans[1], days: { ...changomas.plans[1].days, dateTo: '31/01/2027' } });
  assert.equal(a.id, b.id);
  assert.notEqual(a.hasta, b.hasta);
});

test('naranjax: el id no depende del código del comercio, que cambia todos los días', () => {
  const a = convertir(changomas, changomas.plans[1]);
  const b = convertir({ ...changomas, id: '11111111-2222-4333-8444-555555555555' }, changomas.plans[1]);
  assert.equal(a.id, b.id);
  const viejo = `naranjax:${changomas.id}-${a.id.slice(-10)}`;
  assert.equal(idEstable({ id: viejo, comercio: a.comercio }), a.id); // los guardados con el código viejo se pasan
  assert.equal(idEstable(a), a.id);
  assert.equal(idEstable({ id: 'bbva:123', comercio: 'Coto' }), 'bbva:123');
});

test('naranjax: QR en transporte (dinero en cuenta por la app)', () => {
  const p = convertir(qrTransporte);
  assert.equal(p.rubro, 'transporte');
  assert.equal(p.descuentoPct, 50);
  assert.deepEqual(p.tope, { monto: 5000, frecuencia: 'Mensual' });
  assert.deepEqual(p.dias, []);
  assert.deepEqual(p.medios, ['dinero-en-cuenta', 'app']);
  assert.match(p.condiciones, /Online para todo el país\.$/);
});
