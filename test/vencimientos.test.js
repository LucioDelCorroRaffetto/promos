import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ultimoDia } from '../src/texto.js';
import { requisitos } from '../src/requisitos.js';
import { venceOferta, prepararOfertas } from '../src/ofertas.js';
import { buscar } from '../src/consulta.js';
import { portada } from '../src/portada.js';
import { sincronizar } from '../src/sincronizar.js';
import { tocaLeer, conFallas } from '../scripts/toca-leer.js';

const tipos = (titulo, condiciones = '') => requisitos({ titulo, condiciones }).map((r) => r.tipo);

test('último día útil: cuenta los días de la semana, no solo la fecha de fin', () => {
  assert.equal(ultimoDia({ hasta: '2026-12-27', dias: [3] }), '2026-12-23'); // miércoles, vence domingo
  assert.equal(ultimoDia({ hasta: '2026-12-24', dias: [4] }), '2026-12-24');
  assert.equal(ultimoDia({ hasta: '2027-01-01', dias: [7] }), '2026-12-27'); // cruza de año
  assert.equal(ultimoDia({ hasta: '2026-12-31', dias: [] }), '2026-12-31');
  assert.equal(ultimoDia({ hasta: null, dias: [1] }), null);
  assert.equal(ultimoDia({ desde: '2026-12-24', hasta: '2026-12-25', dias: [1] }), '2026-12-25'); // datos contradictorios
  assert.equal(ultimoDia({ hasta: 'fecha rota', dias: [1] }), 'fecha rota');
});

test('la búsqueda no muestra vencidas ni las que ya no tienen días útiles', () => {
  const p = (id, x) => ({ id, entidad: 'galicia', comercio: id, rubro: 'otros', titulo: '', dias: [], ...x });
  const lista = [p('vencida', { hasta: '2026-12-23' }), p('sindias', { hasta: '2026-12-27', dias: [3] }), p('hoy', { hasta: '2026-12-24' }), p('sinfin', {})];
  assert.deepEqual(buscar(lista, { fecha: '2026-12-24' }).resultados.map((r) => r.id).sort(), ['hoy', 'sinfin']);
  assert.equal(buscar(lista, { fecha: '2026-12-24' }).resultados.find((r) => r.id === 'hoy').ultimo, '2026-12-24');
});

test('portada: la fila de últimos días solo trae las que terminan hoy o mañana', () => {
  const p = (id, x) => ({ id, entidad: id, comercio: id, rubro: 'otros', titulo: '', dias: [], pts: 10, ...x });
  const lista = [...Array.from({ length: 20 }, (_, i) => p(`larga${i}`, { hasta: '2027-03-01', pts: 90, rubro: `r${i}` })), p('a', { hasta: '2026-12-24' }), p('b', { hasta: '2026-12-25' }), p('c', { hasta: '2026-12-30', dias: [4] }), p('d', { hasta: '2026-12-26' })];
  assert.deepEqual(portada(lista, { fecha: '2026-12-24' }).terminan.map((x) => x.id).sort(), ['a', 'b', 'c']);
  assert.deepEqual(portada(lista.slice(0, 21), { fecha: '2026-12-24' }).terminan, []); // una sola no hace fila
});

test('condiciones: marca lo que limita', () => {
  assert.deepEqual(tipos('50% de descuento', 'Ingresando el código 5MASTER. Válido para usuarios nuevos.'), ['nuevos', 'codigo']);
  assert.deepEqual(tipos('50% en tus primeros 5 viajes'), ['nuevos']);
  assert.deepEqual(tipos('50% OFF Primera compra Visa'), ['nuevos']);
  assert.deepEqual(tipos('30%', 'Exclusivo Macro Selecta. Pagando con MODO.'), ['segmento']);
  assert.deepEqual(tipos('20%', 'Exclusivo plan sueldo y jubilados.'), ['sueldo']);
  assert.deepEqual(tipos('10%', 'Beneficio exclusivo para jubilados y pensionados de ANSES.'), ['jubilados']);
  assert.equal(requisitos({ titulo: '20%', condiciones: 'Compra mínima $50000 Tope de reintegro: $15.000' })[0].texto, 'Compra mínima $50.000');
  assert.deepEqual(tipos('10%', 'Compras superiores a $ 1.250.000'), ['minimo']);
  assert.deepEqual(tipos('10% EXCLUSIVO ONLINE'), ['online']);
});

test('condiciones: no marca de más', () => {
  assert.deepEqual(tipos('20%', 'Sin mínimo de compra, tope de reintegro $5.000'), []);
  assert.deepEqual(tipos('20%', 'Sin monto mínimo $0'), []);
  assert.deepEqual(tipos('10%', '(*)Si sos jubilado/a tenés un 5% de reintegro adicional'), []);
  assert.deepEqual(tipos('10%', 'Un 5% adicional para jubilados'), []);
  assert.deepEqual(tipos('10%', 'No solo para plan sueldo'), []);
  assert.deepEqual(tipos('10%', 'Exclusivo con Visa Clásica, Gold, Platinum y Black'), []);
  assert.deepEqual(tipos('10%', 'En tu primer pago de factura del mes'), []);
  assert.deepEqual(tipos('10%', 'Pagando con código QR desde la app'), []);
  assert.deepEqual(tipos('15% de reintegro · Compra Online Exclusivo'), []);
  for (const raro of [{}, { titulo: null, condiciones: null }, { titulo: 20 }, { titulo: 'x'.repeat(20000) }]) assert.deepEqual(requisitos(raro), []);
});

test('ofertas de Telegram: hasta cuándo valen', () => {
  const v = (texto, fecha = '2026-12-24T15:00:00+00:00', tema = 'compras') => venceOferta({ texto, fecha, tema });
  assert.equal(v('$4.225 en Jumbo, hasta el 27/12'), '2026-12-27');
  assert.equal(v('hasta el 18/1, exclusivo online'), '2027-01-18'); // año que viene
  assert.equal(v('Hasta el domingo 27 de diciembre'), '2026-12-27');
  assert.equal(v('⏰ Válido solo por hoy'), '2026-12-24');
  assert.equal(v('Válido solo por hoy', '2026-12-25T01:30:00+00:00'), '2026-12-24'); // 22:30 en Argentina
  assert.equal(v('⏰ Hasta mañana 25/12 a las 10', undefined), '2026-12-25');
  assert.equal(v('hasta mañana'), '2026-12-25');
  assert.equal(v('⏰ Vigente por 6 horas', '2026-12-24T23:00:00Z'), '2026-12-25'); // 20:00 + 6 h
  assert.equal(v('⏰ Vigente por 6 horas'), '2026-12-24');
  assert.equal(v('¡Nuevo cupón de Mercado Libre para hoy!'), '2026-12-24');
  assert.equal(v('Cupón para este jueves'), '2026-12-24');
  assert.equal(v('Cupón para este sábado'), null);
  assert.equal(v('hasta 3/6 cuotas sin interés'), null);
  assert.equal(v('hasta el 31/2'), null);
  assert.equal(v('hasta el 40/15'), null);
  assert.equal(v('Comprá hoy con 60% OFF'), null);
  assert.equal(v('Volá hasta el 15/3', undefined, 'viajes'), null);
  assert.equal(v('hasta el 27/12', 'sin fecha'), null);
  assert.equal(venceOferta(), null);
  const lista = [{ id: 'a', texto: 'solo por hoy', fecha: '2026-12-23T15:00:00Z' }, { id: 'b', texto: 'Compra mínima: $150.000', fecha: '2026-12-23T15:00:00Z' }];
  const r = prepararOfertas(lista, '2026-12-24');
  assert.deepEqual(r.map((o) => o.id), ['b']);
  assert.equal(r[0].requisitos[0].texto, 'Compra mínima $150.000');
});

test('guardia: lo que no aparece hace más de una semana se va igual', () => {
  const p = (id, verificadaEl) => ({ id, fuente: 'x', hasta: null, verificadaEl, huella: 'h' });
  const actuales = [...Array.from({ length: 30 }, (_, i) => p(`viejo${i}`, '2026-12-10T10:00:00Z')), ...Array.from({ length: 10 }, (_, i) => p(`reciente${i}`, '2026-12-20T10:00:00Z')), p('sinfecha')];
  const { promos, cambios } = sincronizar(actuales, 'x', [], { hoy: '2026-12-24', ahora: '2026-12-24T10:00:00Z', completa: true });
  assert.equal(cambios.sospechosa, true);
  assert.equal(promos.length, 11);
});

test('nube: si se salteó la lectura de la mañana, la hace la corrida siguiente', () => {
  const ahora = Date.parse('2026-12-25T13:37:00Z');
  const f = (h) => ({ ultimaLectura: new Date(ahora - h * 3_600_000).toISOString() });
  assert.equal(tocaLeer({ a: f(26), b: f(26), c: f(1) }, { ahora }), true);
  assert.equal(tocaLeer({ a: f(3), b: f(3), c: f(50) }, { ahora }), false);
  assert.equal(tocaLeer({}, { ahora }), true);
  assert.equal(tocaLeer(undefined, { ahora }), true);
  const el = (t) => ({ a: { ultimaLectura: t } });
  // Ayer se leyó tarde (14:30): hoy a las 7:07 toca igual. Y si ya se leyó a las 7:07, a las 8:23 no.
  assert.equal(tocaLeer(el('2026-12-25T17:30:00Z'), { ahora: Date.parse('2026-12-26T10:07:00Z') }), true);
  assert.equal(tocaLeer(el('2026-12-26T10:20:00Z'), { ahora: Date.parse('2026-12-26T11:23:00Z') }), false);
  // De noche, y antes de las 0, no se vuelve a leer lo de ese día; a la madrugada siguiente sí.
  assert.equal(tocaLeer(el('2026-12-26T10:20:00Z'), { ahora: Date.parse('2026-12-27T01:37:00Z') }), false);
  assert.equal(tocaLeer(el('2026-12-26T10:20:00Z'), { ahora: Date.parse('2026-12-27T02:59:00Z') }), false);
  assert.equal(tocaLeer(el('2026-12-26T10:20:00Z'), { ahora: Date.parse('2026-12-27T07:42:00Z') }), true);
  assert.equal(tocaLeer(el('2026-12-27T08:50:00Z'), { ahora: Date.parse('2026-12-27T16:16:00Z') }), false);
  // Con la hora de la lectura general, releer algunos bancos no cuenta como la lectura del día.
  const general = '2026-12-26T16:55:00Z';
  assert.equal(tocaLeer(el('2026-12-27T03:10:00Z'), { general, ahora: Date.parse('2026-12-27T03:30:00Z') }), true);
  assert.equal(tocaLeer(el('2026-12-20T00:00:00Z'), { general, ahora: Date.parse('2026-12-27T02:30:00Z') }), false);
  assert.equal(tocaLeer(el('2026-12-27T03:10:00Z'), { general: 'rota', ahora: Date.parse('2026-12-27T03:30:00Z') }), false);
  assert.deepEqual(conFallas({ a: { fallasSeguidas: 3, error: '500' }, b: { fallasSeguidas: 2 }, c: null }), ['a: 3 días seguidos (500)']);
});
