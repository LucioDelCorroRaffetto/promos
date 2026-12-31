// Los cruces entre mejoras que se hicieron por separado: que todas respeten las tarjetas y el mismo dato de tope.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { paginaComercio } from '../src/comercio.js';
import { semana } from '../src/semana.js';
import { porIds } from '../src/consulta.js';
import { crearAsistente } from '../src/asistente.js';
import { candidatasPortada } from '../src/portada-datos.js';

const HOY = '2026-12-30';
let n = 0;
const P = (extra) => ({ id: `j${++n}`, comercio: 'Coto', entidad: 'galicia', rubro: 'supermercados', titulo: '', descuentoPct: 20, cuotas: null, tope: null, dias: [], desde: null, hasta: null, medios: [], marca: 'Coto', ...extra });
const credito = { medios: ['credito'], tarjeta: { tipos: ['credito'] } };
const debito = { bancos: { galicia: { tipos: ['debito'] } } };

test('solo débito: la página del comercio, mi semana y los avisos no dicen "te sirve" en una de crédito', () => {
  const caro = P({ ...credito, descuentoPct: 35 }); const va = P({ descuentoPct: 15 });
  const pag = paginaComercio([caro, va], { comercio: 'Coto', fecha: HOY, bancos: ['galicia'], tarjetas: debito });
  assert.equal(pag.mejorHoy.id, va.id);
  const x = pag.promos.find((p) => p.id === caro.id);
  assert.deepEqual([x.loTengo, x.falta], [false, 'Pide crédito']);
  const s = semana([caro, va], { hoy: HOY, bancos: ['galicia'], tarjetas: debito });
  assert.equal(s.compras[0].mejor.promo.id, va.id);
  assert.equal(porIds([caro], { ids: [caro.id], fecha: HOY, bancos: ['galicia'], tarjetas: debito })[0].loTengo, false);
  // Sin el detalle cargado, nada se esconde.
  assert.equal(semana([caro, va], { hoy: HOY, bancos: ['galicia'] }).compras[0].mejor.promo.id, caro.id);
});

test('jubilados: si lo cargaste, puede ir primera; si no, no', () => {
  const jub = P({ descuentoPct: 30, requisitos: [{ tipo: 'jubilados', texto: 'Solo jubilados o pensionados' }] }); const comun = P({});
  const con = (tarjetas) => [semana([jub, comun], { hoy: HOY, bancos: ['galicia'], tarjetas }).compras[0].mejor.promo.id,
    paginaComercio([jub, comun], { comercio: 'Coto', fecha: HOY, bancos: ['galicia'], tarjetas }).mejorHoy.id];
  assert.deepEqual(con({ bancos: {}, jubilado: true }), [jub.id, jub.id]);
  assert.deepEqual(con(null), [comun.id, comun.id]);
});

test('la portada guarda opciones para quien tiene solo débito', () => {
  const l = Array.from({ length: 14 }, (_, i) => P({ ...credito, comercio: `Super ${i}`, marca: undefined, descuentoPct: 40, tope: { monto: 90000 } }));
  const va = P({ comercio: 'Almacén Pepe', marca: undefined, descuentoPct: 10 });
  assert.ok(candidatasPortada([...l, va], { hoy: HOY }).some((p) => p.id === va.id));
});

test('sin tope: portada y topes leen lo mismo', () => {
  const [a, b] = [P({ condiciones: 'Sin tope de reintegro.' }), P({ comercio: 'Jumbo', condiciones: 'Sin límite de compras por cliente.' })];
  const r = candidatasPortada([a, b], { hoy: HOY });
  assert.deepEqual([a, b].map((x) => r.find((p) => p.id === x.id).sinTope), [true, undefined]);
});

test('el service worker guarda todos los módulos y su lista termina donde se le suman los datos', async () => {
  const sw = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
  const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("'manifest.json']"));
  for (const [, f] of app.matchAll(/^import .* from '\.\/([^']+)';/gm)) assert.ok(sw.includes(`'${f}'`), f);
});

test('chat: sin crédito, un club no va al fondo; y una suscripción no gana como comida', async () => {
  const G = (e) => P({ rubro: 'gastronomia', marca: undefined, ...e });
  const a = crearAsistente([G({ comercio: 'Mostaza', entidad: 'clarin365', titulo: '30% de descuento', descuentoPct: 30 }), G({ comercio: 'Havanna', entidad: 'santander', medios: ['debito'], descuentoPct: 15 }),
    G({ comercio: 'Rappi', entidad: 'clarin365', titulo: '80% de descuento en la suscripción de Rappi Pro', descuentoPct: 80 })], []);
  const r = await a.responder('no tengo crédito, algo para comer?', null, { hoy: HOY, bancos: ['clarin365', 'santander'] });
  assert.equal(r.promos[0].comercio, 'Mostaza');
  assert.doesNotMatch(r.texto, /no aclara si va con débito/);
});

test('la app se puede instalar: íconos PNG de 192 y 512, del tamaño que dicen y guardados sin conexión', async () => {
  const leer = (f, c) => readFile(new URL(`../public/${f}`, import.meta.url), c);
  const { icons } = JSON.parse(await leer('manifest.json', 'utf8'));
  const sw = await leer('sw.js', 'utf8');
  for (const n of [192, 512]) assert.ok(icons.some((i) => i.sizes === `${n}x${n}` && i.type === 'image/png' && i.purpose === 'any'), String(n));
  assert.ok(icons.some((i) => i.purpose === 'maskable'));
  for (const i of icons.filter((x) => x.type === 'image/png')) {
    const b = await leer(i.src);
    assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes);
    assert.ok(sw.includes(`'${i.src}'`), i.src);
  }
  assert.match(await leer('index.html', 'utf8'), /apple-touch-icon" href="icono-180\.png"/);
});

test('con una ventana abierta no se mueve la página de atrás, y todo lo que importa la app queda sin conexión', async () => {
  const leer = (f) => readFile(new URL(`../public/${f}`, import.meta.url), 'utf8');
  assert.match(await leer('estilos.css'), /html:has\(dialog:modal\) \{ overflow: hidden;/);
  const sw = await leer('sw.js');
  for (const [, m] of (await leer('app.js')).matchAll(/from '\.\/([\w-]+\.js)'/g)) assert.ok(sw.includes(`'${m}'`), m);
});
