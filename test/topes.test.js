import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avisoTope, cadaCuanto, editar, esperarHasta, hoyAR, leerCondiciones, porPreguntar, responder, seRenueva, topeDe, topeRestante, topesEnUso, tramo } from '../public/topes.js';
import { nuevaCompra, resumen, validarCompras } from '../public/historial.js';
import { crearVista } from '../public/compras-vista.js';
import { crearAsistente } from '../src/asistente.js';

const P = (extra = {}) => ({ id: 'galicia:1', comercio: 'Coto', rubro: 'supermercados', entidadNombre: 'Galicia', beneficio: '20% off', descuentoPct: 20, tope: { monto: 10000, frecuencia: 'Mensual' }, hasta: '2027-06-30', cobro: 'reintegro', ...extra });
let n = 0;
const C = (fecha, monto, extra = {}, como) => ({ ...nuevaCompra(P(extra), { fecha, monto, como }), id: `c${++n}` });
const lee = (condiciones, x = {}) => leerCondiciones({ descuentoPct: 20, tope: null, titulo: '', condiciones, ...x });
const restante = (lista, hoy, extra = {}) => { const p = P(extra); return topeRestante({ promo: p.id, tope: topeDe(p), desde: p.desde, banco: p.entidadNombre, comercio: p.comercio }, validarCompras(lista), hoy); };

test('"sin tope" solo si la promo lo dice', () => {
  assert.equal(lee('20% de ahorro. Sin tope de reintegro.').avisoTope, 'sin');
  assert.equal(lee('Tope: Sin tope. Reintegro en el resumen de tu tarjeta.').avisoTope, 'sin');
  assert.equal(lee('Ver legales - Sin límite de reintegro.').avisoTope, 'sin');
  assert.equal(lee('Todos los martes.').avisoTope, 'no');
  assert.equal(lee('Sin límite de compras por cliente.').avisoTope, 'no');
  assert.equal(lee('Tope de reintegro: USD 20 por transacción.').avisoTope, 'letra');
  assert.deepEqual(lee('Sin tope', { descuentoPct: null, cuotas: 6 }), {}, 'solo cuotas: no se habla de tope');
  assert.equal(avisoTope({ descuentoPct: 20, tope: null, avisoTope: 'no' }), 'El banco no informa el tope');
  assert.equal(avisoTope({ descuentoPct: 20, tope: null }), '', 'sin condiciones leídas no se afirma nada');
  assert.equal(avisoTope({ descuentoPct: 20, tope: { monto: 5 }, avisoTope: 'no' }), '');
});

test('el tope que está solo en la letra chica', () => {
  assert.deepEqual(lee('Tope de reintegro: $50.000 por cliente por mes. Incluye compras.', { tope: { monto: 50000, frecuencia: 'Cliente' } }).tope, { monto: 50000, frecuencia: 'Mensual' });
  assert.deepEqual(lee('Tope de reintegro: $6.000 por miércoles y por persona.', { tope: { monto: 6000, frecuencia: null } }).tope, { monto: 6000, frecuencia: 'Semanal' });
  assert.deepEqual(lee('TOPE POR PLAZO DE VIGENCIA $40.000', { tope: { monto: 40000, frecuencia: null } }).tope.frecuencia, 'Por vigencia');
  assert.deepEqual(lee('Tope de reintegro por transacción $2.000.').tope, { monto: 2000, frecuencia: 'Por compra' });
  assert.equal(lee('TOPE DE $9.000 CON LA COMPRA DE UN HOTEL', { tope: { monto: 9000, frecuencia: null } }).tope, undefined);
  assert.equal(lee('Tope: $9.000 por mes', { tope: { monto: 9000, frecuencia: 'Semanal' } }).tope, undefined, 'lo que dio el banco manda');
  assert.ok(lee('Tope de reintegro: $10.000 mensual. Tope compartido con las demás promociones').topeCompartido);
  assert.deepEqual(['Mensual', 'Por compra', 'Tope Transaccion', 'Diario', 'Semanal', 'Por vigencia', 'Cliente', null].map(cadaCuanto), ['mes', 'compra', 'compra', 'dia', 'semana', 'vigencia', null, null]);
});

test('reintegro, descuento en el momento o no se sabe; y el plazo si lo dice', () => {
  assert.equal(lee('Descuento aplicado en el acto. Tope de devolución $10.000.').cobro, 'momento');
  assert.equal(lee('El descuento se hará en el momento del pago, en línea de caja.').cobro, 'momento');
  assert.equal(lee('20% de ahorro todos los martes').cobro, undefined);
  assert.equal(lee('Exclusivo clientes con acreditación de haberes').cobro, undefined);
  const plazo = (t) => lee(t).plazo;
  assert.equal(plazo('Sin tope de reintegro.'), undefined);
  assert.equal(plazo('EL REINTEGRO SE VERÁ REFLEJADO DENTRO DE LOS 30 DÍAS POSTERIORES'), 30);
  assert.equal(plazo('El reintegro se acreditará en la cuenta dentro de los 10 días hábiles'), 14);
  assert.equal(plazo('Acreditación: hasta 60 dias.'), 60);
  assert.equal(plazo('Acreditación: Inmediato.'), 1);
  assert.equal(plazo('El reintegro será aplicado en la billetera dentro de las 72hs'), 3);
  assert.equal(plazo('Reintegro del 20%. Válido por 90 días.'), undefined);
});

test('hora argentina: el mes y la semana cambian a la medianoche de acá', () => {
  assert.equal(hoyAR(new Date('2027-01-01T02:30:00Z')), '2026-12-31');
  assert.equal(hoyAR(new Date('2027-01-01T03:30:00Z')), '2027-01-01');
  assert.equal(tramo('semana', '2027-01-03'), '2026-12-28', 'el domingo es de la semana que empezó el lunes, aunque cambie el año');
  assert.equal(tramo('semana', '2027-01-04'), '2027-01-04');
  assert.equal(seRenueva('semana', '2027-01-03'), '2027-01-04');
  assert.equal(seRenueva('mes', '2026-12-31'), '2027-01-01');
  assert.equal(seRenueva('dia', '2026-12-31'), '2027-01-01');
  assert.equal(seRenueva('vigencia', '2026-12-31'), null);
});

test('tope que queda según cada cuánto', () => {
  const lista = [C('2026-12-29', 20000), C('2026-12-10', 10000), C('2026-11-30', 90000)];
  assert.deepEqual((({ usado, queda, compras }) => ({ usado, queda, compras }))(restante(lista, '2026-12-29')), { usado: 6000, queda: 4000, compras: 2 });
  assert.equal(restante(lista, '2027-01-01').queda, 10000, 'mes nuevo, tope nuevo');
  const sem = { tope: { monto: 10000, frecuencia: 'Semanal' } };
  const s = [C('2026-12-28', 20000, sem), C('2026-12-27', 30000, sem)];
  assert.equal(restante(s, '2026-12-29', sem).queda, 6000);
  assert.equal(restante(s, '2027-01-04', sem).queda, 10000);
  const dia = { tope: { monto: 10000, frecuencia: 'Diario' } };
  assert.equal(restante([C('2026-12-28', 20000, dia)], '2026-12-29', dia).queda, 10000);
  const vig = { tope: { monto: 10000, frecuencia: 'Por vigencia' }, desde: '2026-10-01' };
  assert.equal(restante([C('2026-10-05', 20000, vig), C('2026-09-05', 20000, vig)], '2026-12-29', vig).queda, 6000);
  const com = { tope: { monto: 10000, frecuencia: 'Por compra' } };
  assert.equal(restante([C('2026-12-29', 90000, com)], '2026-12-29', com).queda, 10000);
  assert.equal(restante(lista, '2026-12-29', { tope: null }), null);
});

test('tope sin frecuencia: cuenta por mes, sin recortar otras compras, y lo avisa', () => {
  const x = { tope: { monto: 10000, frecuencia: 'Cliente' } };
  const l = validarCompras([C('2026-12-29', 90000, x), C('2026-12-10', 90000, x)]);
  assert.deepEqual(l.map((c) => c.ahorro), [10000, 10000]);
  const r = restante(l, '2026-12-29', x);
  assert.equal(r.cada, null); assert.equal(r.queda, 0); assert.equal(r.usado, 10000);
});

test('varias compras de la misma promo comparten el tope; borrar o editar lo devuelve', () => {
  const [b, a] = [C('2026-12-20', 40000), C('2026-12-10', 40000)];
  let l = validarCompras([b, a]);
  assert.deepEqual(l.map((c) => c.ahorro), [2000, 8000], 'la primera se lleva lo suyo');
  assert.equal(resumen(l, '2026-12-29').ahorroMes, 10000);
  l = validarCompras([C('2026-12-21', 40000), ...l]);
  assert.equal(l[0].ahorro, 0, 'tope agotado');
  assert.equal(validarCompras(JSON.parse(JSON.stringify(l)))[0].ahorro, 0, 'se guarda y se lee igual');
  assert.deepEqual(validarCompras(l.filter((c) => c.id !== a.id)).map((c) => c.ahorro), [2000, 8000]);
  assert.equal(validarCompras(editar(l, a.id, { monto: 5000, fecha: '2026-12-10', como: 'pendiente' })).at(-1).ahorro, 1000);
  assert.equal(validarCompras(editar(l, a.id, { monto: null, fecha: '2026-12-10' })).at(-1).ahorro, null);
  const mismoDia = validarCompras([{ ...b, fecha: '2026-12-10' }, a]);
  assert.deepEqual(mismoDia.map((c) => c.ahorro), [2000, 8000], 'el mismo día, primero la que anotó antes');
});

test('compra sin monto y tope compartido: avisa sin inventar', () => {
  const r = restante([C('2026-12-20', null), C('2026-12-21', 10000)], '2026-12-29');
  assert.equal(r.sinMonto, 1); assert.equal(r.queda, 8000);
  const otra = restante([C('2026-12-20', 20000, { id: 'galicia:2', comercio: 'Día' }), C('2026-12-20', 20000, { id: 'bbva:2', comercio: 'Día', entidadNombre: 'BBVA' })], '2026-12-29');
  assert.equal(otra.otros, 4000); assert.equal(otra.compras, 0); assert.equal(otra.queda, 10000);
});

test('promo vencida o que ya no está: sale de los topes, pero la compra y el reintegro siguen', () => {
  const l = validarCompras([C('2026-12-20', 20000, { hasta: '2026-12-25' }), C('2026-12-20', 20000, { id: 'galicia:2' })]);
  assert.deepEqual(topesEnUso(l, '2026-12-29').map((x) => x.compra.promo), ['galicia:2']);
  assert.equal(porPreguntar(l, '2027-02-01').length, 2);
});

test('pregunta cuando pasó el plazo, y según la respuesta', () => {
  let l = validarCompras([C('2026-11-20', 20000), C('2026-11-20', 20000, { id: 'x:2', plazo: 14 }), C('2026-11-20', 20000, { id: 'x:3', cobro: 'momento' }), C('2026-11-20', 20000, { id: 'x:4', cobro: undefined })]);
  const [comun, corta] = l;
  assert.equal(esperarHasta(comun), '2026-12-20');
  assert.deepEqual(porPreguntar(l, '2026-12-04').length, 0);
  assert.deepEqual(porPreguntar(l, '2026-12-05').map((c) => c.id), [corta.id]);
  assert.deepEqual(porPreguntar(l, '2026-12-21').map((c) => c.id), [comun.id, corta.id], 'ni las del momento ni las que no se sabe');
  l = validarCompras(responder(l, comun.id, 'todavia', '2026-12-21'));
  assert.ok(!porPreguntar(l, '2026-12-27').some((c) => c.id === comun.id));
  assert.ok(porPreguntar(l, '2026-12-28').some((c) => c.id === comun.id), 'vuelve a preguntar a la semana');
  l = validarCompras(responder(l, comun.id, 'no', '2026-12-28'));
  l = validarCompras(responder(l, corta.id, 'si', '2026-12-28'));
  assert.equal(porPreguntar(l, '2027-06-01').length, 0);
  assert.equal(resumen(l, '2026-11-30').ahorroMes, 12000, 'lo que no llegó no es ahorro');
  l = validarCompras(editar(l, corta.id, { monto: 20000, fecha: '2026-11-20', como: 'momento' }));
  assert.equal(l.find((c) => c.id === corta.id).cobro, 'momento');
  assert.equal(C('2026-11-20', 1000, { cobro: undefined }, 'pendiente').estado, 'pendiente', 'si no se sabe, lo dice la persona');
});

test('las compras viejas no se pierden ni cambian de monto', () => {
  const vieja = { id: 'v1', fecha: '2026-12-01', promo: 'galicia:1', comercio: 'Coto', rubro: 'supermercados', banco: 'Galicia', beneficio: '25% off + 3 cuotas', monto: 100000, ahorro: 15000 };
  const cuotas = { ...vieja, id: 'v2', beneficio: '6 cuotas sin interés', monto: 5000, ahorro: null };
  const l = validarCompras([vieja, { ...vieja, id: 'v3' }, cuotas]);
  assert.deepEqual(l.map((c) => c.ahorro), [15000, 15000, null]);
  assert.deepEqual([l[0].pct, l[0].tope, l[0].cobro, l[2].pct], [25, { monto: 15000, cada: 'nose' }, null, null]);
  assert.equal(porPreguntar(l, '2027-06-01').length, 0, 'no pregunta por algo que no sabemos si era reintegro');
  assert.deepEqual(topesEnUso(l, '2026-12-29'), []);
  assert.deepEqual(validarCompras(JSON.parse(JSON.stringify(l))), l, 'releer no cambia nada');
  assert.equal(validarCompras(editar(l, 'v1', { monto: 20000, fecha: '2026-12-01', como: '' })).find((c) => c.id === 'v1').ahorro, 5000);
});

test('campos nuevos rotos o tocados se descartan', () => {
  const [c] = validarCompras([{ ...C('2026-12-20', 1000), pct: 900, tope: { monto: 'x' }, cobro: 'otro', estado: 'raro', plazo: 1e9, preguntar: '<b>', hasta: 5 }]);
  assert.deepEqual([c.pct, c.tope, c.cobro, c.estado, c.plazo, c.preguntar, c.hasta], [null, null, null, null, null, null, null]);
});

test('lo que se dibuja va escapado y dice lo que corresponde', () => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x]);
  const v = crearVista({ esc, icono: () => '', plata: (x) => `$${Math.round(x)}` });
  const malo = { id: 'a<b>:1', comercio: '<img src=x>', entidadNombre: '"><script>', beneficio: '<i>' };
  const l = validarCompras([{ ...C('2026-11-01', 20000, malo), id: '"<b>' }, C('2026-12-20', 20000, malo)]);
  const html = [v.topes(l, '2026-12-29'), v.pregunta(l, '2026-12-29'), v.pregunta(l, '2026-12-29', l[1].id), ...l.flatMap((c) => ['editar', 'reclamar'].map((que) => v.fila(c, '2026-12-29', { id: c.id, que })))].join('');
  assert.doesNotMatch(html, /<img|<script|<b>"|"<b>|<i>/);
  assert.match(v.topes(l, '2026-12-29'), /Te quedan <b>\$6000<\/b> de tope/);
  assert.match(v.pregunta(l, '2026-12-29'), /¿Te devolvieron la plata\?/);
  assert.equal(v.pregunta([], '2026-12-29'), '');
  assert.match(v.topeFicha(P(), [l[1], C('2026-12-20', 90000)], '2026-12-29'), /Ya usaste todo el tope/);
  assert.equal(v.topeFicha(P(), [], '2026-12-29'), '');
});

test('el chat distingue "sin tope" de "no lo informa"', async () => {
  const base = { entidad: 'galicia', rubro: 'supermercados', titulo: '', cuotas: null, tope: null, dias: [], desde: null, hasta: '2026-12-31', medios: [], condiciones: '', url: '' };
  const a = crearAsistente([{ ...base, id: '1', comercio: 'Coto', descuentoPct: 20, avisoTope: 'no' }, { ...base, id: '2', comercio: 'Carrefour', descuentoPct: 15, avisoTope: 'sin' }], []);
  const di = async (...frases) => { let ctx = null; let r; for (const f of frases) { r = await a.responder(f, ctx, { hoy: '2026-12-24', bancos: [], traerLocales: async () => [] }); ctx = r.ctx; } return r; };
  assert.match((await di('coto', 'qué tope tiene?')).texto, /El banco no informa el tope/);
  assert.match((await di('carrefour', 'qué tope tiene?')).texto, /no tiene tope/);
  assert.deepEqual((await di('súper sin tope')).promos.map((p) => p.id), ['2']);
  assert.match((await di('coto', 'cuánto tope me queda?')).texto, /Mis compras/);
});
