import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createECDH, createPublicKey, verify } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { autorizacion, cifrar, DESTINO, dispositivoValido, leerClaves, mandar } from '../src/avisos/push.js';
import { armarAviso, esDelComercio, huellaAviso, prepararDia, validarPreferencias, vigentes } from '../src/avisos/elegir.js';
import { abrirBase, aCampos, deCampos, pedirPermiso } from '../src/avisos/base.js';
import { correr, horaAR, segundosHastaLaNoche } from '../src/avisos/enviar.js';
import { comercioValido, conDispositivo, idsDeAviso, limpiar, sinDispositivo, soporte } from '../public/avisos.js';
import { normalizar } from '../src/texto.js';
import { porIds } from '../src/consulta.js';

const HOY = '2026-12-29'; // martes
const promo = (id, extra) => ({ id, entidad: 'galicia', comercio: 'Coto', rubro: 'supermercados', titulo: '', descuentoPct: 20, cuotas: null, tope: null, dias: [], desde: null, hasta: null, medios: [], condiciones: '', ...extra });
const PROMOS = [
  promo('galicia:1'),
  promo('galicia:2', { comercio: 'Diadora', rubro: 'indumentaria', descuentoPct: 30 }),
  promo('galicia:3', { comercio: 'YPF', rubro: 'combustible', descuentoPct: 10, dias: [3] }), // solo miércoles
  promo('bbva:4', { entidad: 'bbva', comercio: 'Día', descuentoPct: 15 }),
  promo('galicia:5', { comercio: 'Farmacity', rubro: 'farmacia', descuentoPct: 25, condiciones: 'Solo para usuarios nuevos.' }),
  promo('galicia:6', { comercio: 'Havanna', rubro: 'gastronomia', hasta: '2026-12-28' }), // vencida
];
const dia = prepararDia(PROMOS, HOY);
const aviso = (pref, bancos = ['galicia'], claves = []) => armarAviso(dia, { preferencias: validarPreferencias(pref), bancos, claves });

// ---------- Cifrado y envío ----------
const VECTOR = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
const FCM = 'https://fcm.googleapis.com/fcm/send/abc:DEF-1';
const disp = (n) => ({ endpoint: `${FCM}${n}`, ...VECTOR });
function claves() { const ec = createECDH('prime256v1'); ec.setPrivateKey(Buffer.alloc(32, 7)); return leerClaves(ec.getPublicKey('base64url'), Buffer.alloc(32, 7).toString('base64url')); } // inventadas, solo para el test

test('avisos: cifra igual que el ejemplo oficial (RFC 8291)', () => {
  const r = cifrar('When I grow up, I want to be a watermelon', VECTOR, { sal: Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'), privada: Buffer.from('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'base64url') });
  assert.equal(r.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('avisos: la firma vale y no lleva ningún mail', () => {
  const c = claves();
  const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(autorizacion(FCM, c, 'https://ejemplo.test/', 0));
  const [cab, cuerpo, firma] = t.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(cuerpo, 'base64url')), { aud: 'https://fcm.googleapis.com', exp: 43200, sub: 'https://ejemplo.test/' });
  assert.equal(k, c.publica);
  assert.ok(verify('sha256', Buffer.from(`${cab}.${cuerpo}`), { key: createPublicKey(c.firma), dsaEncoding: 'ieee-p1363' }, Buffer.from(firma, 'base64url')));
  assert.throws(() => leerClaves(c.publica, Buffer.alloc(32, 9).toString('base64url')), /pareja/);
  assert.throws(() => leerClaves('', ''), /incompletas/);
});
test('avisos: solo manda a servicios de push conocidos', () => {
  for (const u of [FCM, 'https://updates.push.services.mozilla.com/wpush/v2/gAA', 'https://web.push.apple.com/QGx', 'https://wns2-par02p.notify.windows.com/w/?token=BQY%2b']) assert.ok(DESTINO.test(u), u);
  for (const u of ['http://fcm.googleapis.com/x', 'https://malo.test/x', 'https://fcm.googleapis.com.malo.test/x', 'https://malo.test/fcm.googleapis.com/x', 'https://a@fcm.googleapis.com/x', 'https://push.apple.com.malo.test/x']) assert.ok(!DESTINO.test(u), u);
  assert.ok(dispositivoValido(disp(1)));
  assert.ok(!dispositivoValido({ ...disp(1), auth: 'corta' }));
  assert.ok(!dispositivoValido(null));
});
test('avisos: respuestas del servicio, con reintentos', async () => {
  const op = (estados) => { const pedidos = []; return { pedidos, claves: claves(), contacto: 'https://ejemplo.test/', esperar: async () => {}, pedir: async (url, o) => { pedidos.push(o); const s = estados.shift(); if (!s) throw new Error('red'); return { status: s }; } }; };
  assert.equal(await mandar(disp(1), {}, op([201])), 'ok');
  assert.equal(await mandar(disp(1), {}, op([410])), 'no-existe');
  assert.equal(await mandar(disp(1), {}, op([404])), 'no-existe');
  assert.equal(await mandar(disp(1), {}, op([403])), 'fallo'); // clave cambiada: no es motivo para borrarlo
  assert.equal(await mandar(disp(1), {}, op([500, 0, 201])), 'ok');
  assert.equal(await mandar(disp(1), {}, op([429, 503, 500])), 'fallo');
  const rotas = { ...disp(1), p256dh: `B${'A'.repeat(86)}` };
  assert.equal(await mandar(rotas, {}, op([])), 'no-existe');
  const o = op([201]); await mandar(disp(1), { texto: 'secreto' }, o);
  assert.ok(!o.pedidos[0].body.toString('latin1').includes('secreto'));
  assert.equal(o.pedidos[0].redirect, 'error');
});

// ---------- Qué se avisa ----------
test('avisos: el resumen trae solo lo que sirve hoy con sus bancos', () => {
  const a = aviso({ resumen: true });
  assert.deepEqual(a.mensaje.ids.sort(), ['galicia:1', 'galicia:2']); // ni la de otro día, ni otro banco, ni clientes nuevos, ni la vencida
  assert.match(a.mensaje.texto, /Coto: 20% con Galicia/);
});
test('avisos: comercios y rubros elegidos', () => {
  assert.deepEqual(aviso({ favoritos: true, comercios: ['dia'] }, ['bbva', 'galicia']).mensaje.ids, ['bbva:4']); // Día, no Diadora
  assert.equal(aviso({ favoritos: true, comercios: ['dia'] }), null); // la de Día es de un banco que no tiene
  assert.equal(aviso({ favoritos: true, rubros: ['combustible'] }), null); // hoy no
  assert.equal(aviso({ favoritos: true, rubros: ['indumentaria'] }).mensaje.titulo, 'Hoy hay promo en Diadora');
  assert.equal(aviso({ favoritos: true, resumen: true, comercios: ['coto'] }).mensaje.ids[0], 'galicia:1');
  assert.ok(esDelComercio({ comercio: "McDonald's" }, 'mcdonalds'));
  assert.ok(esDelComercio({ comercio: 'Coto Digital' }, 'coto'));
  assert.ok(!esDelComercio({ comercio: 'Cotonificio' }, 'coto'));
});
test('avisos: sin bancos, sin nada elegido o sin promos no se manda', () => {
  assert.equal(aviso({ resumen: true }, []), null);
  assert.equal(aviso({ comercios: ['coto'] }), null);
  assert.equal(aviso({ resumen: true }, ['icbc']), null);
});
test('avisos: no repite la misma promo por seis días, aunque cambie el código o el tope', () => {
  const primero = aviso({ resumen: true });
  assert.equal(aviso({ resumen: true }, ['galicia'], primero.claves), null);
  const semana = primero.claves.map((c) => c.replace(HOY, '2026-12-22'));
  assert.ok(aviso({ resumen: true }, ['galicia'], semana));
  assert.equal(huellaAviso(PROMOS[0]), huellaAviso({ ...PROMOS[0], id: 'otro', tope: { monto: 5 }, hasta: '2027-01-31' }));
  assert.deepEqual(vigentes(['2026-12-23:aaaaaaaa', '2026-12-22:bbbbbbbb', 'roto', null, '2027-01-01:cccccccc'], HOY), ['2026-12-23:aaaaaaaa']);
});
test('avisos: lo guardado se valida otra vez', () => {
  assert.deepEqual(validarPreferencias({ resumen: 'si', favoritos: true, comercios: ['coto', '<b>x', 5, 'coto'], rubros: ['otros', 'viajes', '../x'] }), { resumen: false, favoritos: true, comercios: ['coto'], rubros: ['viajes'] });
});

// ---------- Corrida ----------
function baseFalsa(docs, perfiles) {
  const m = new Map(Object.entries(docs).map(([uid, datos]) => [uid, { datos, v: 1 }]));
  const ver = (uid) => { const d = m.get(uid); return d ? { uid, datos: structuredClone(d.datos), version: d.v } : null; };
  return {
    m, escrituras: 0,
    suscripciones: async () => [...m.keys()].map(ver),
    perfiles: async (uids) => new Map(uids.filter((u) => perfiles[u]).map((u) => [u, perfiles[u]])),
    leer: async (uid) => ver(uid),
    async guardar(uid, version, campos) { const d = m.get(uid); if (d?.v !== version) return false; this.escrituras++; m.set(uid, { datos: { ...d.datos, ...campos }, v: version + 1 }); return true; },
    async borrar(uid, version) { if (m.get(uid)?.v !== version) return false; m.delete(uid); return true; },
  };
}
const suscripto = (...n) => ({ dispositivos: n.map(disp), resumen: true, favoritos: false, comercios: [], rubros: [] });

test('avisos: varios dispositivos, y la segunda corrida del día no manda nada', async () => {
  const base = baseFalsa({ ana: suscripto(1, 2), beto: suscripto(3) }, { ana: { bancos: ['galicia'] }, beto: { bancos: ['icbc'] } });
  const enviados = [];
  const enviar = async (d) => { enviados.push(d.endpoint); return 'ok'; };
  const c = await correr({ promos: PROMOS, hoy: HOY, base, enviar });
  assert.equal(enviados.length, 2);
  assert.deepEqual([c.avisadas, c.sinNada, c.enviados], [1, 1, 2]);
  await correr({ promos: PROMOS, hoy: HOY, base, enviar });
  assert.equal(enviados.length, 2);
  await correr({ promos: PROMOS, hoy: '2026-12-31', base, enviar }); // otro día, mismas promos
  assert.equal(enviados.length, 2);
});
test('avisos: dos corridas a la vez mandan una sola vez', async () => {
  const base = baseFalsa({ ana: suscripto(1) }, { ana: { bancos: ['galicia'] } });
  let n = 0; const op = { promos: PROMOS, hoy: HOY, base, enviar: async () => { n++; return 'ok'; } };
  await Promise.all([correr(op), correr(op)]);
  assert.equal(n, 1);
});
test('avisos: borra los dispositivos que ya no existen, y todo si no queda ninguno', async () => {
  const base = baseFalsa({ ana: suscripto(1, 2), beto: suscripto(3) }, { ana: { bancos: ['galicia'] }, beto: { bancos: ['galicia'] } });
  const c = await correr({ promos: PROMOS, hoy: HOY, base, enviar: async (d) => (d.endpoint === disp(2).endpoint ? 'ok' : 'no-existe') });
  assert.deepEqual(base.m.get('ana').datos.dispositivos, [disp(2)]);
  assert.ok(!base.m.has('beto'));
  assert.equal(c.dadosDeBaja, 2);
});
test('avisos: usa el perfil de ahora y saltea al que borró su perfil', async () => {
  const base = baseFalsa({ ana: suscripto(1), beto: suscripto(2) }, { ana: { bancos: ['bbva'] } });
  const ids = []; const c = await correr({ promos: PROMOS, hoy: HOY, base, enviar: async (d, m) => { ids.push(...m.ids); return 'ok'; } });
  assert.deepEqual(ids, ['bbva:4']);
  assert.equal(c.sinNada, 1);
});
test('avisos: el simulacro no manda ni escribe', async () => {
  const base = baseFalsa({ ana: suscripto(1) }, { ana: { bancos: ['galicia'] } });
  const c = await correr({ promos: PROMOS, hoy: HOY, base, simular: true, enviar: () => assert.fail('mandó') });
  assert.equal(c.avisadas, 1); assert.equal(base.escrituras, 0);
});
test('avisos: horario de Argentina', () => {
  assert.equal(horaAR(new Date('2026-12-29T02:10:00Z')), 23);
  assert.equal(horaAR(new Date('2026-12-29T11:23:00Z')), 8);
  assert.equal(segundosHastaLaNoche(new Date('2026-12-29T11:30:00Z')), 13.5 * 3600);
});

// ---------- Firestore ----------
test('avisos: ida y vuelta con el formato de Firestore', () => {
  const d = { ...suscripto(1), enviado: { fecha: HOY, claves: ['x'] } };
  assert.deepEqual(deCampos(aCampos(d)), d);
  assert.deepEqual(deCampos({ l: { arrayValue: {} }, n: { integerValue: '3' } }), { l: [], n: 3 });
});
test('avisos: los errores de Firestore no nombran a nadie', async () => {
  const res = (status, cuerpo) => async () => new Response(JSON.stringify(cuerpo), { status });
  const base = (r) => abrirBase({ proyecto: 'p', permiso: 't', pedir: r });
  await assert.rejects(base(res(403, { error: { status: 'PERMISSION_DENIED', message: 'avisos/uid-secreto' } })).suscripciones(), (e) => !/secreto/.test(e.message) && e.estado === 403);
  assert.equal(await base(res(400, { error: { status: 'FAILED_PRECONDITION' } })).guardar('u', 'v', { a: 'b' }), false);
  await assert.rejects(base(res(400, { error: { status: 'INVALID_ARGUMENT' } })).guardar('u', 'v', { a: 'b' }));
});
test('avisos: lee todas las páginas y pide el permiso para el proveedor correcto', async () => {
  const doc = (u) => ({ name: `projects/p/databases/(default)/documents/avisos/${u}`, fields: aCampos(suscripto(1)), updateTime: 't' });
  const paginas = [{ documents: [doc('a')], nextPageToken: 'z' }, { documents: [doc('b')] }];
  const s = await abrirBase({ proyecto: 'p', permiso: 't', pedir: async () => Response.json(paginas.shift()) }).suscripciones();
  assert.deepEqual(s.map((x) => x.uid), ['a', 'b']);
  const proveedor = 'projects/1/locations/global/workloadIdentityPools/avisos/providers/github';
  const pedidos = [];
  const t = await pedirPermiso({ proveedor, env: { ACTIONS_ID_TOKEN_REQUEST_URL: 'https://gh.test/?x=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'a' }, pedir: async (u, o) => { pedidos.push([u, o]); return Response.json(pedidos.length === 1 ? { value: 'jwt' } : { access_token: 'ok' }); } });
  assert.equal(t, 'ok');
  assert.ok(pedidos[0][0].endsWith(`&audience=${encodeURIComponent(`//iam.googleapis.com/${proveedor}`)}`));
  assert.equal(JSON.parse(pedidos[1][1].body).subjectToken, 'jwt');
  await assert.rejects(pedirPermiso({ proveedor: 'x' }), /mal escrito/);
});

// ---------- Navegador ----------
test('avisos: sumar y sacar dispositivos', () => {
  let d = conDispositivo(null, disp(1));
  assert.equal(d.resumen, true); assert.equal(d.favoritos, false);
  d = conDispositivo(d, disp(1)); assert.equal(d.dispositivos.length, 1);
  d = conDispositivo(d, disp(2), disp(1).endpoint); assert.deepEqual(d.dispositivos, [disp(2)]); // cambió la dirección
  for (const n of [3, 4, 5, 6, 7]) d = conDispositivo({ ...d, enviado: { fecha: HOY } }, disp(n));
  assert.equal(d.dispositivos.length, 5); assert.equal(d.dispositivos[0].endpoint, disp(3).endpoint);
  assert.equal(d.enviado.fecha, HOY); // no borra la marca de lo ya mandado
  assert.equal(sinDispositivo(d, disp(3).endpoint).dispositivos.length, 4);
  assert.equal(sinDispositivo(conDispositivo(null, disp(1)), disp(1).endpoint), null);
});
test('avisos: comercios escritos a mano, sin teléfonos ni tarjetas', () => {
  assert.equal(comercioValido(" McDonald's "), 'mcdonalds');
  assert.equal(comercioValido('Día %'), 'dia');
  for (const x of ['', 'a', '4509 9535 6623 3704', '<>', null]) assert.equal(comercioValido(x), null);
  for (const x of ["McDonald's", 'Día', 'C&A', 'Pedidos  Ya!']) assert.equal(limpiar(x), normalizar(x));
});
test('avisos: soporte según el navegador', () => {
  const w = (extra, nav = {}) => ({ navigator: { userAgent: '', ...nav }, ...extra });
  const con = (permission) => w({ PushManager: 1, Notification: { permission } }, { serviceWorker: 1 });
  assert.equal(soporte(con('default')), 'si');
  assert.equal(soporte(con('denied')), 'negado');
  assert.equal(soporte(w({}, { userAgent: 'iPhone' })), 'iphone');
  assert.equal(soporte(w({}, { userAgent: 'Macintosh', maxTouchPoints: 5 })), 'iphone');
  assert.equal(soporte(w({})), 'no');
});
test('avisos: abre las promos del aviso, en orden y sin las vencidas', () => {
  assert.deepEqual(idsDeAviso('#aviso=galicia%3A1,naranjax%3Aa%252Cb'), ['galicia:1', 'naranjax:a%2Cb']);
  for (const h of ['', '#ofertas', '#aviso=', '#aviso=%E0%A4%A']) assert.deepEqual(idsDeAviso(h), []);
  assert.deepEqual(porIds(PROMOS, { ids: ['bbva:4', 'galicia:6', 'nada', 'galicia:1'], fecha: HOY }).map((p) => p.id), ['bbva:4', 'galicia:1']);
});
test('avisos: el service worker muestra siempre algo y solo abre la app', async () => {
  const oye = {}; const vistos = []; const abiertos = []; let ventanas = [];
  const self = { addEventListener: (t, f) => { oye[t] = f; }, registration: { scope: 'https://x.test/promos/', showNotification: async (t, o) => { vistos.push([t, o]); } }, clients: { matchAll: async () => ventanas, openWindow: async (u) => { abiertos.push(u); } } };
  vm.runInNewContext(await readFile(new URL('../public/sw-avisos.js', import.meta.url), 'utf8'), { self });
  const correrEvento = async (t, e) => { let p; oye[t]({ ...e, waitUntil: (x) => { p = x; } }); await p; };
  await correrEvento('push', { data: { json: () => ({ titulo: 'Hola', texto: 'Coto', ids: ['a:1', 2] }) } });
  await correrEvento('push', { data: null });
  await correrEvento('push', { data: { json: () => null } });
  assert.equal(vistos.length, 3); assert.equal(vistos[0][0], 'Hola'); assert.equal(vistos[0][1].data.ids.join(), 'a:1'); assert.ok(vistos[1][0]);
  const tocar = (ids) => correrEvento('notificationclick', { notification: { close() {}, data: { ids } } });
  await tocar(['a:1', 'https://malo.test']);
  assert.deepEqual(abiertos, ['https://x.test/promos/#aviso=a%3A1,https%3A%2F%2Fmalo.test']);
  const mensajes = []; ventanas = [{ url: 'https://x.test/otra', postMessage: () => assert.fail() }, { url: 'https://x.test/promos/', focus: async () => {}, postMessage: (m) => mensajes.push(m) }];
  await tocar(['a:1']);
  assert.equal(mensajes[0].ids.join(), 'a:1'); assert.equal(abiertos.length, 1);
});
test('avisos: las reglas protegen perfiles y avisos por cuenta, y aceptan las mismas direcciones que el envío', async () => {
  const leer = async (f) => (await readFile(new URL(`../${f}`, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
  const reglas = await leer('firestore.rules');
  for (const c of ['perfiles', 'avisos']) assert.match(reglas, new RegExp(`match /${c}/\\{uid\\} \\{\\s+function esSuyo\\(\\) \\{\\s+return request\\.auth != null && request\\.auth\\.uid == uid;`));
  assert.ok([...reglas.matchAll(/allow [^;]+;/g)].every(([a]) => /: if esSuyo\(\)/.test(a)));
  const re = new RegExp(`^${/endpoint\.matches\('(.+?)'\)/.exec(reglas)[1]}$`);
  for (const u of [FCM, 'https://web.push.apple.com/QGx', 'https://malo.test/x', 'https://fcm.googleapis.com.malo.test/x']) assert.equal(re.test(u), DESTINO.test(u), u);
});
