import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidatasSemana, feriado, proximosDias, semana } from '../src/semana.js';
import { candidatasPortada } from '../src/portada-datos.js';
import { requisitos } from '../src/requisitos.js';
import { validarMontos } from '../public/semana-vista.js';

const HOY = '2026-12-29'; // martes; el viernes es 1° de enero
let n = 0;
const P = (comercio, entidad, descuentoPct, extra = {}) => ({ id: `p${++n}`, comercio, entidad, rubro: 'supermercados', titulo: '', descuentoPct, cuotas: null, tope: null, sinTope: true, dias: [], desde: null, hasta: '2027-01-31', medios: [], marca: comercio, ...extra });
const tope = (monto) => ({ tope: { monto, frecuencia: 'Mensual' }, sinTope: undefined });
const ver = (promos, op = {}, id = 'supermercados') => semana(promos, { hoy: HOY, ...op }).compras.find((c) => c.id === id);

test('el tope manda: 30% con tope chico pierde contra 20% sin tope, y se da vuelta en una compra chica', () => {
  const l = [P('Coto', 'galicia', 30, tope(5000)), P('Jumbo', 'galicia', 20)];
  const grande = ver(l, { montos: { supermercados: 100000 } });
  assert.deepEqual([grande.mejor.promo.comercio, grande.mejor.ahorro, grande.segunda.promo.comercio, grande.segunda.ahorro], ['Jumbo', 20000, 'Coto', 5000]);
  assert.equal(ver(l, { montos: { supermercados: 10000 } }).mejor.promo.comercio, 'Coto');
});

test('si el banco no informa el tope, lo dice y pesa menos', () => {
  const r = ver([P('Coto', 'galicia', 22, { sinTope: undefined }), P('Jumbo', 'galicia', 20)]);
  assert.equal(r.mejor.promo.comercio, 'Jumbo'); assert.equal(r.mejor.tope, 'sin'); assert.equal(r.segunda.tope, 'noInforma');
});

test('la semana cruza de mes y de año, con el feriado marcado', () => {
  const r = semana([P('Coto', 'galicia', 20, { dias: [6], desde: '2027-01-01' })], { hoy: HOY });
  assert.deepEqual(r.dias.map((d) => d.fecha), ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']);
  assert.deepEqual(r.dias.map((d) => d.dia), [2, 3, 4, 5, 6, 7, 1]);
  assert.equal(r.dias[3].feriado, 'Año Nuevo');
  assert.equal(r.compras[0].mejor.fecha, '2027-01-02');
  assert.deepEqual(r.dias[4].compras, ['supermercados']);
  assert.deepEqual(proximosDias('2028-02-27', 4), ['2028-02-27', '2028-02-28', '2028-02-29', '2028-03-01']);
});

test('vencimientos a mitad de semana: solo días en que sigue vigente', () => {
  const r = ver([P('Coto', 'galicia', 20, { hasta: '2026-12-31', dias: [3, 5] })]);
  assert.equal(r.mejor.fecha, '2026-12-30'); assert.deepEqual(r.mejor.otrosDias, []);
  assert.equal(ver([P('Coto', 'galicia', 20, { hasta: '2026-12-31', dias: [6] })]).mejor, null);
});

test('feriado de cierre: prefiere otro día y, si no hay, avisa; a la nafta no le afecta', () => {
  assert.equal(ver([P('Coto', 'galicia', 20, { dias: [5, 6] })]).mejor.fecha, '2027-01-02');
  assert.equal(ver([P('Coto', 'galicia', 20, { dias: [5] })]).mejor.cerrado, true);
  const nafta = ver([P('YPF', 'galicia', 20, { rubro: 'combustible', dias: [5] })], {}, 'combustible').mejor;
  assert.deepEqual([nafta.fecha, nafta.cerrado], ['2027-01-01', false]);
});

test('feriados: fijos, móviles y trasladables', () => {
  assert.equal(feriado('2026-02-16'), 'Carnaval'); assert.equal(feriado('2026-02-17'), 'Carnaval');
  assert.equal(feriado('2026-04-03'), 'Viernes Santo'); assert.equal(feriado('2027-03-26'), 'Viernes Santo');
  assert.equal(feriado('2026-06-15'), 'Güemes'); assert.equal(feriado('2026-06-17'), null); // miércoles, pasa al lunes
  assert.equal(feriado('2025-11-24'), 'Soberanía Nacional'); // jueves, pasa al lunes siguiente
  assert.equal(feriado('2026-12-30'), null);
});

test('con condición especial nunca va primera, aunque rinda más', () => {
  const jub = { requisitos: [{ tipo: 'jubilados', texto: 'Solo jubilados o pensionados' }] };
  const l = [P('Coto', 'galicia', 40, jub), P('Jumbo', 'galicia', 10)];
  const r = ver(l);
  assert.equal(r.mejor.promo.comercio, 'Jumbo'); assert.equal(r.segunda.condicion, 'Solo jubilados o pensionados');
  const sola = ver([l[0]]);
  assert.equal(sola.mejor, null); assert.equal(sola.segunda.promo.comercio, 'Coto');
  assert.equal(ver(l, { bancos: ['galicia', 'anses'] }).mejor.promo.comercio, 'Coto', 'marcó ANSES: cumple');
});

test('MODO que pide un banco puntual: solo para quien lo tiene', () => {
  const l = [P('YPF', 'modo', 30, { rubro: 'combustible', meta: { bancos: ['macro'] } }), P('Shell', 'modo', 10, { rubro: 'combustible' })];
  assert.equal(ver(l, { bancos: ['macro'] }, 'combustible').mejor.promo.soloBancos, 'solo Macro');
  const g = ver(l, { bancos: ['galicia'] }, 'combustible');
  assert.equal(g.mejor.promo.comercio, 'Shell'); assert.equal(g.segunda, null);
  const m = ver(l, { bancos: ['modo'] }, 'combustible'); // no dijo con qué banco usa MODO
  assert.equal(m.mejor.promo.comercio, 'Shell'); assert.match(m.segunda.condicion, /solo Macro/);
});

test('sin bancos muestra lo mejor en general; con un banco sin promos, lo dice y muestra una ajena', () => {
  const l = [P('Coto', 'galicia', 20)];
  const general = semana(l, { hoy: HOY });
  assert.equal(general.conBancos, false); assert.equal(general.compras[0].mejor.promo.comercio, 'Coto');
  const r = ver(l, { bancos: ['prex'] });
  assert.equal(r.mejor, null); assert.equal(r.segunda, null); assert.equal(r.ajena.promo.entidad, 'galicia');
  assert.equal(ver([]).ajena, null);
});

test('un comercio desconocido solo gana por mucha diferencia', () => {
  const raro = P('Almacén Pepe', 'galicia', 25, { marca: undefined });
  assert.equal(ver([raro, P('Coto', 'galicia', 20)]).mejor.promo.comercio, 'Coto');
  assert.equal(ver([{ ...raro, descuentoPct: 45 }, P('Coto', 'galicia', 20)]).mejor.promo.comercio, 'Almacén Pepe');
  assert.equal(ver([raro]).mejor.promo.comercio, 'Almacén Pepe');
});

test('empates: el día que sale a comprar, después el más cercano; y siempre el mismo resultado', () => {
  const l = [P('Coto', 'galicia', 20, { dias: [6] }), P('Jumbo', 'galicia', 20, { dias: [4] })];
  assert.equal(ver(l).mejor.promo.comercio, 'Jumbo');
  assert.equal(ver(l, { preferidos: [6] }).mejor.promo.comercio, 'Coto');
  assert.equal(ver([P('Coto', 'galicia', 20)], { preferidos: [6] }).mejor.fecha, '2027-01-02');
  assert.equal(ver([...l].reverse()).mejor.promo.id, ver(l).mejor.promo.id);
});

test('la segunda opción es otra de verdad', () => {
  const r = ver([P('Coto', 'galicia', 20), P('Coto', 'modo', 20), P('Jumbo', 'galicia', 15)], { bancos: ['galicia'] });
  assert.equal(r.segunda.promo.comercio, 'Jumbo');
  const nafta = { rubro: 'combustible', dias: [5], ...tope(10000) };
  assert.equal(ver([P('Shell', 'nacion', 20, nafta), P('Combustible', 'nacion', 20, { ...nafta, marca: undefined })], {}, 'combustible').segunda, null);
});

test('no cuentan: mínimo mayor a la compra, un solo producto, solo cuotas ni otros usos del rubro', () => {
  const minimo = P('Coto', 'galicia', 20, { requisitos: [{ tipo: 'minimo', texto: 'Compra mínima $90.000' }] });
  assert.equal(ver([minimo]).mejor, null);
  assert.ok(ver([minimo], { montos: { supermercados: 90000 } }).mejor);
  assert.equal(ver([P('Mostaza', 'personalpay', 40, { rubro: 'gastronomia', titulo: '40% de descuento en Sundae' })], {}, 'gastronomia').mejor, null);
  assert.ok(ver([P('Mostaza', 'personalpay', 40, { rubro: 'gastronomia', titulo: '40% de descuento en el total de la compra' })], {}, 'gastronomia').mejor);
  assert.equal(ver([P('Coto', 'galicia', null, { cuotas: 6 })]).mejor, null);
  assert.equal(ver([P('Juleriaque', 'galicia', 30, { rubro: 'farmacia' })], {}, 'farmacia').mejor, null);
  assert.equal(ver([P('Shell Lubricantes', 'galicia', 30, { rubro: 'combustible' })], {}, 'combustible').mejor, null);
});

test('la portada lleva lo que hace falta: la mejor de cada banco de MODO y si no tiene tope', () => {
  const l = Array.from({ length: 12 }, (_, i) => P(`Super ${i}`, 'modo', 30, { marca: undefined, sinTope: undefined, tope: { monto: 90000 } }));
  const tapada = P('Almacén Pepe', 'modo', 15, { marca: undefined, sinTope: undefined, meta: { bancos: ['comafi'] }, condiciones: 'Sin tope de reintegro.' });
  assert.ok(candidatasSemana([...l, tapada], HOY).has(tapada.id));
  assert.equal(candidatasPortada([...l, tapada], { hoy: HOY }).find((p) => p.id === tapada.id).sinTope, true);
});

test('requisitos: programas y jubilados que solo figuran en el nombre', () => {
  const t = (p) => requisitos(p).map((r) => r.tipo);
  assert.deepEqual(t({ titulo: '50% de ahorro', comercio: 'Todas las farmacias Jubilados' }), ['jubilados']);
  assert.deepEqual(t({ titulo: '25%', comercio: 'Farmacity', condiciones: 'Beneficio exclusivo para clientes suscriptos a Sorpresa Santander.' }), ['segmento']);
  assert.deepEqual(t({ id: 'modo:30off-x-3-macroselecta-nov26', titulo: '30% de reintegro Nivel 3', comercio: 'X' }), ['segmento']);
  assert.deepEqual(t({ titulo: '20%', comercio: 'Coto' }), []);
});

test('montos guardados: se ignora lo roto', () => {
  assert.deepEqual(validarMontos({ supermercados: 50000, combustible: 'x', farmacia: -3, '<b>': 5000, gastronomia: 1e12 }), { supermercados: 50000 });
  assert.deepEqual(validarMontos(null), {}); assert.deepEqual(validarMontos([5000]), {});
});
