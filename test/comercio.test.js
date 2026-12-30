import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claveComercio, comerciosDe } from '../public/nombres.js';
import { dondeVale, comerciosQueCoinciden, grupoDe, paginaComercio } from '../src/comercio.js';

const HOY = '2026-12-29'; // martes
let n = 0;
const promo = (x) => ({ id: `x:${++n}`, entidad: 'galicia', comercio: 'Coto', rubro: 'supermercados', titulo: '', descuentoPct: 20, cuotas: null, tope: null, dias: [], medios: [], desde: null, hasta: '2027-03-31', condiciones: '', url: null, fuente: 'x', ...x });
const pagina = (l, op) => paginaComercio(l, { comercio: 'coto', fecha: HOY, ...op });
const claves = (c) => comerciosDe(c).map((x) => x.clave);

test('claveComercio: el mismo comercio escrito distinto', () => {
  for (const c of ["McDonald's", 'Mc Donald´s', 'MCDONALDS', 'mcdonalds']) assert.equal(claveComercio(c), 'mcdonalds', c);
  for (const c of ['Coto', 'COTO', 'Coto Digital', 'Cotodigital', 'Supermercados Coto']) assert.equal(claveComercio(c), 'coto', c);
  for (const c of ['Vea', 'VEA.COM.AR', 'Vea. Com. Ar', 'Vea - Jubilados']) assert.equal(claveComercio(c), 'vea', c);
  assert.equal(claveComercio('MasOnline'), claveComercio('HiperChangomas'));
  assert.equal(claveComercio('Bossa.com.ar'), claveComercio('BOSSA'));
});

test('claveComercio: nombres parecidos que son otro comercio', () => {
  for (const [a, b] of [['Nikel Shoes', 'Nike'], ['Puma Energy', 'Puma'], ['Shell Mosconi', 'Shell'], ['Día y Noche', 'Día'], ['Diarco', 'Día'], ['Easy Golf', 'Easy'], ['Discover Ushuaia', 'Disco'], ['Librería Jumbo', 'Jumbo'], ['La Esquina Helados', 'La Esquina']]) {
    assert.notEqual(claveComercio(a), claveComercio(b), a);
    assert.ok(claveComercio(a), a);
  }
});

test('claveComercio: la clave se puede volver a leer desde la dirección', () => {
  for (const c of ["McDonald's", 'Aerolíneas Argentinas', 'Puma Energy', '47 Street', 'Más Go', 'Bossa.com.ar', 'H&M', 'Pago & García']) assert.equal(claveComercio(claveComercio(c)), claveComercio(c), c);
});

test('comerciosDe: listas de marcas y nombres genéricos', () => {
  assert.deepEqual(claves('Farmacity, Simplicity, Get The Look'), ['farmacity', 'simplicity', 'getthelook']);
  assert.deepEqual(claves('Dexter, Moov y Stock Center'), ['dexter', 'moov', 'stockcenter']);
  assert.deepEqual(claves('Carrefour Hiper, Market y Express'), ['carrefour']);
  assert.deepEqual(claves('Ortiz, Jose Orlando'), ['ortizjoseorlando']);
  for (const c of ['Comercios adheridos', 'Supermercados', 'Todos los comercios', 'Gastronomía adherida', 'Varios', '', null, '¡!']) assert.deepEqual(claves(c), [], String(c));
  assert.ok(claveComercio('Farmacia del Pueblo'));
});

test('paginaComercio: separa hoy, la semana y las cuotas', () => {
  const r = pagina([
    promo({ id: 'hoy', dias: [2], descuentoPct: 25 }), promo({ id: 'siempre', entidad: 'bbva', descuentoPct: 10 }), promo({ id: 'jueves', comercio: 'Coto Digital', dias: [4], descuentoPct: 30 }),
    promo({ id: 'cuotas', descuentoPct: null, cuotas: 12 }), promo({ id: 'ambas', entidad: 'macro', descuentoPct: 15, cuotas: 3 }), promo({ id: 'enero', desde: '2027-01-20', descuentoPct: 40 }),
    promo({ id: 'vencida', hasta: '2026-12-28' }), promo({ id: 'otro', comercio: 'Cotonificio' }),
  ]);
  const ids = (gs) => gs.flatMap((g) => g.promos);
  assert.equal(r.promos.find((x) => x.id === 'jueves').dondeVale, 'online');
  assert.ok(r.promos.every((x) => !('canal' in x))); // con `canal`, la app la abriría como oferta de Telegram
  assert.equal(r.nombre, 'COTO'); assert.equal(r.total, 6);
  assert.deepEqual(ids(r.hoy), ['hoy', 'ambas', 'siempre']);
  assert.equal(r.mejorHoy.id, 'hoy');
  assert.deepEqual(ids(r.cuotas), ['cuotas']);
  assert.deepEqual(ids(r.despues), ['enero']);
  assert.deepEqual(r.semana.map((d) => d.dia), [3, 4, 5, 6, 7, 1]);
  assert.deepEqual(ids(r.semana[1].grupos), ['jueves']); // las de todos los días no se repiten
  assert.equal(r.semana[1].mejor.id, 'jueves');
  assert.equal(r.semana[0].total, 2); assert.equal(r.siempre, 2);
});

test('paginaComercio: primero tus bancos, y el mejor es de los tuyos', () => {
  const l = [promo({ id: 'a', descuentoPct: 35 }), promo({ id: 'b', entidad: 'macro', descuentoPct: 15 }), promo({ id: 'c', entidad: 'macro', descuentoPct: 20 })];
  const r = pagina(l, { bancos: ['macro'] });
  assert.deepEqual(r.hoy.map((g) => [g.id, g.tuyo, g.ajeno]), [['macro', true, false], ['galicia', false, true]]);
  assert.deepEqual(r.hoy[0].promos, ['c', 'b']);
  assert.equal(r.mejorHoy.id, 'c');
  const sin = pagina(l);
  assert.deepEqual(sin.hoy.map((g) => g.id), ['galicia', 'macro']);
  assert.ok(sin.hoy.every((g) => !g.tuyo && !g.ajeno));
  assert.equal(pagina(l, { bancos: ['bbva'] }).mejorHoy.ajeno, true);
});

test('paginaComercio: una promo de MODO que pide un banco va con ese banco', () => {
  const modo = (id, bancos) => promo({ id, entidad: 'modo', meta: { bancos } });
  const r = pagina([modo('m1', ['macro']), modo('m2', ['bbva', 'galicia']), modo('m3', [])], { bancos: ['galicia'] });
  const de = Object.fromEntries(r.hoy.map((g) => [g.id, g.promos]));
  assert.deepEqual(de, { galicia: ['m2'], modo: ['m3'], macro: ['m1'] });
  assert.equal(r.hoy.at(-1).id, 'macro');
  assert.equal(grupoDe(modo('m4', ['bbva', 'galicia'])), 'modo');
  assert.equal(grupoDe(modo('m5', ['Modo'])), 'modo'); // no es un banco conocido
});

test('paginaComercio: lo que es para pocos no es "el mejor de hoy"', () => {
  const r = pagina([promo({ id: 'jub', descuentoPct: 50, requisitos: [{ tipo: 'jubilados', texto: 'Solo jubilados' }] }), promo({ id: 'normal', descuentoPct: 20 })]);
  assert.equal(r.mejorHoy.id, 'normal'); assert.equal(r.mejorHoy.hayCondicionado, true);
});

test('paginaComercio: sin promos hoy dice cuál es la próxima; sin ninguna, null', () => {
  const r = pagina([promo({ id: 'v', dias: [5] })]);
  assert.equal(r.mejorHoy, null); assert.deepEqual(r.hoy, []); assert.equal(r.proximo, '2027-01-01'); assert.equal(r.total, 1);
  assert.equal(pagina([promo({ hasta: '2026-12-01' })]), null);
  assert.equal(pagina([promo({ comercio: 'Comercios adheridos' })], { comercio: 'Comercios adheridos' }), null);
});

test('paginaComercio: aclara sucursales y avisa si el nombre puede ser de dos negocios', () => {
  const f = paginaComercio([promo({ comercio: 'Farmacity' }), promo({ comercio: 'Farmacity - Riestra', descuentoPct: 5 })], { comercio: 'Farmacity', fecha: HOY });
  assert.deepEqual(f.promos.map((x) => x.sucursal), [undefined, 'Farmacity - Riestra']);
  const l = [promo({ comercio: 'La Cueva', rubro: 'educacion' }), promo({ comercio: 'LA CUEVA', rubro: 'indumentaria', descuentoPct: 5 })];
  assert.equal(paginaComercio(l, { comercio: 'la cueva', fecha: HOY }).puedenSerVarios, true);
  assert.equal(paginaComercio(l, { comercio: 'la cueva', fecha: HOY }).nombre, 'La Cueva');
  assert.equal(f.puedenSerVarios, false);
});

test('paginaComercio: con cientos de promos no repite ni pierde ninguna', () => {
  const l = Array.from({ length: 400 }, (_, i) => promo({ entidad: ['galicia', 'bbva', 'macro'][i % 3], descuentoPct: 5 + (i % 90), tope: { monto: 1000 + i } }));
  const r = pagina([...l, { ...l[0], id: 'repetida' }]);
  assert.equal(r.total, 400);
  assert.equal(new Set(r.hoy.flatMap((g) => g.promos)).size, 400);
});

test('dondeVale: solo cuando el dato existe', () => {
  assert.equal(dondeVale(promo({})), null);
  assert.equal(dondeVale(promo({ medios: ['online', 'presencial'] })), 'ambos');
  assert.equal(dondeVale(promo({ medios: ['presencial'] })), 'local');
  assert.equal(dondeVale(promo({ requisitos: [{ tipo: 'online' }] })), 'online');
  assert.equal(dondeVale(promo({ comercio: 'Vea.com.ar' })), 'online');
  assert.equal(dondeVale(promo({ fuente: 'carrefour', condiciones: 'Válido en: Hipermercados, Market.' })), 'local');
  assert.equal(dondeVale(promo({ id: 'carrefour:1', fuente: undefined, condiciones: 'Válido en: Market, carrefour.com.ar.' })), 'ambos');
});

test('comerciosQueCoinciden: el exacto primero, junta grafías y tolera errores', () => {
  const l = [promo({ comercio: 'Nikel Shoes' }), promo({ comercio: 'Nikel Shoes', descuentoPct: 5 }), promo({ comercio: 'NIKE' }), promo({ comercio: "McDonald's" }), promo({ comercio: 'Mc Donald´s', descuentoPct: 5 }), promo({ comercio: 'Comercios adheridos' })];
  const ver = (q) => comerciosQueCoinciden(l, { q, fecha: HOY }).map((c) => [c.nombre, c.total]);
  assert.deepEqual(ver('nike'), [['NIKE', 1], ['Nikel Shoes', 2]]);
  assert.deepEqual(ver('macdonalds'), [["McDonald's", 2]]);
  assert.deepEqual(ver('comercios'), []); assert.deepEqual(ver(''), []);
});
