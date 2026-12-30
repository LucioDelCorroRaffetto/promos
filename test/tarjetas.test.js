import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comoLoTengo, tarjetaQuePide, textoPide, revisar } from '../src/tarjetas.js';
import { buscar, loTengo } from '../src/consulta.js';
import { portada } from '../src/portada.js';
import { requisitos } from '../src/requisitos.js';
import { crearAsistente } from '../src/asistente.js';
import { resolver } from '../public/cuenta.js';
import { hayDetalle, resumenTarjetas, soloDeBancos, validarTarjetas } from '../public/tarjetas.js';
import { ENTIDADES } from '../src/modelo.js';

const HOY = '2026-12-24';
const p = (entidad, medios, x = {}) => {
  const r = { id: `${entidad}:${medios}${x.id ?? ''}`, entidad, fuente: entidad, comercio: 'Coto', rubro: 'supermercados', titulo: '20% de ahorro', descuentoPct: 20, cuotas: null, tope: null, dias: [], desde: null, hasta: null, condiciones: '', url: 'https://banco.test/', medios, ...x };
  return { ...r, tarjeta: tarjetaQuePide(r), requisitos: requisitos(r) };
};
const con = (bancos, x = {}) => ({ bancos, ...x });
const mira = (promo, mios, t) => comoLoTengo(promo, new Set(mios), t);

test('qué tarjeta pide: solo lo que el banco dice y es confiable', () => {
  const pide = (e, m, x) => tarjetaQuePide(p(e, m, x));
  assert.deepEqual(pide('bbva', ['credito']), { tipos: ['credito'] });
  assert.deepEqual(pide('galicia', ['visa', 'credito', 'qr-modo']), { tipos: ['credito'], marcas: ['visa'] });
  assert.equal(pide('galicia', ['credito', 'debito']), null); // con cualquiera
  assert.equal(pide('galicia', []), null);
  assert.equal(pide('galicia', ['qr-modo']), null);
  assert.deepEqual(pide('macro', ['credito', 'visa', 'mastercard', 'amex', 'cabal']), { tipos: ['credito'] });
  assert.equal(pide('personalpay', ['visa']), null);
  assert.equal(pide('naranjax', ['credito']), null); // las billeteras no se detallan
  assert.equal(pide('ciudad', ['credito', 'visa', 'buepp']), null); // también se paga sin tarjeta
  assert.equal(pide('nacion', ['debito'], { descuentoPct: null, cuotas: 3 }), null); // cuotas con débito: dato mal cargado
});

test('la marca de los lectores que la buscan en los legales se confirma con el texto', () => {
  assert.equal(tarjetaQuePide(p('santander', ['credito', 'debito', 'visa'])), null);
  assert.deepEqual(tarjetaQuePide(p('santander', ['nfc', 'credito', 'visa'], { condiciones: 'Pagando con Tarjeta Santander Visa Crédito.' })), { tipos: ['credito'], marcas: ['visa'] });
  assert.deepEqual(tarjetaQuePide(p('patagonia', ['credito', 'visa'], { condiciones: 'CON TARJETAS DE CRÉDITO VISA, MASTERCARD Y AMEX' })), { tipos: ['credito'] });
});

test('textoPide', () => {
  assert.equal(textoPide({ tipos: ['credito'], marcas: ['visa', 'mastercard'] }), 'Pide crédito Visa o Mastercard');
  assert.equal(textoPide({ tipos: ['debito'] }), 'Pide débito');
  assert.equal(textoPide({ tipos: ['credito', 'debito'], marcas: ['visa'] }), 'Pide Visa, de crédito o débito');
});

test('sin detalle cargado no se esconde nada: es igual que antes', () => {
  for (const x of [p('galicia', ['credito']), p('galicia', ['debito']), p('galicia', []), p('macro', ['credito'], { condiciones: 'Exclusivo Macro Selecta.' })]) {
    for (const t of [undefined, null, con({}), con({ bbva: { tipos: ['debito'] } })]) assert.equal(loTengo(x, new Set([x.entidad]), t), true);
  }
  assert.equal(mira(p('galicia', ['credito', 'amex']), ['galicia']).aclara, 'Pide crédito Amex');
  assert.equal(mira(p('galicia', ['credito']), ['galicia']).aclara, undefined); // casi todas: sería ruido
  assert.equal(loTengo(p('galicia', ['credito']), new Set()), null);
});

test('crédito, débito y marca', () => {
  const debito = con({ galicia: { tipos: ['debito'] } });
  assert.deepEqual(mira(p('galicia', ['credito', 'visa']), ['galicia'], debito), { tengo: false, falta: 'Pide crédito' });
  assert.equal(mira(p('galicia', ['credito', 'debito', 'visa', 'mastercard']), ['galicia'], debito).tengo, true);
  assert.equal(mira(p('galicia', []), ['galicia'], debito).tengo, true); // no dice qué pide
  const visa = con({ galicia: { tipos: ['credito'], marcas: ['visa'] } });
  assert.deepEqual(mira(p('galicia', ['credito', 'visa']), ['galicia'], visa), { tengo: true });
  assert.equal(mira(p('galicia', ['credito', 'mastercard']), ['galicia'], visa).falta, 'Pide Mastercard');
  assert.equal(mira(p('galicia', ['debito']), ['galicia'], visa).falta, 'Pide débito');
  // Cargó crédito pero no la marca: se aclara, no se esconde.
  assert.deepEqual(mira(p('galicia', ['credito', 'amex']), ['galicia'], con({ galicia: { tipos: ['credito'] } })), { tengo: true, aclara: 'Pide crédito Amex' });
  // La marca que cargás es la de crédito: la de débito no descarta.
  assert.equal(mira(p('galicia', ['debito', 'visa']), ['galicia'], con({ galicia: { tipos: ['credito', 'debito'], marcas: ['mastercard'] } })).tengo, true);
});

test('segmento, sueldo y jubilación', () => {
  const selecta = p('macro', ['credito'], { condiciones: 'Exclusivo Macro Selecta.' });
  assert.equal(mira(selecta, ['macro'], con({ macro: { segmentos: [] } })).falta, 'Solo Selecta');
  assert.equal(mira(selecta, ['macro'], con({ macro: { segmentos: ['Platinum'] } })).tengo, false);
  assert.equal(mira(selecta, ['macro'], con({ macro: { tipos: ['credito'] } })).tengo, true); // no contestó
  assert.equal(mira(selecta, ['macro'], con({ macro: { tipos: ['credito'], segmentos: ['Selecta'] } })).exclusiva, true);
  const gold = p('bbva', ['credito'], { condiciones: 'Exclusivo tarjetas Gold.' }); // no se pudo elegir en el perfil
  assert.equal(mira(gold, ['bbva'], con({ bbva: { segmentos: [] } })).tengo, true);

  const sueldo = p('ciudad', [], { condiciones: 'Exclusivo para clientes plan sueldo.' });
  assert.equal(mira(sueldo, ['ciudad'], con({}, { cobra: [] })).falta, 'Pide cobrar ahí');
  assert.equal(mira(sueldo, ['ciudad'], con({}, { cobra: ['ciudad'] })).exclusiva, true);
  assert.equal(mira(sueldo, ['ciudad'], con({})).tengo, true);

  const jub = p('todos', [], { condiciones: 'Exclusivo para jubilados.' });
  assert.equal(mira(jub, ['galicia'], con({}, { jubilado: false })).falta, 'Solo jubilados');
  assert.equal(mira(jub, ['galicia'], con({}, { jubilado: true })).tengo, true);
});

test('MODO: cuenta la tarjeta del banco que pide', () => {
  const t = con({ galicia: { tipos: ['debito'] } });
  const deBancos = (bancos) => p('modo', ['qr-modo', 'credito'], { meta: { bancos } });
  assert.equal(mira(deBancos(['galicia']), ['galicia', 'bbva'], t).falta, 'Pide crédito');
  assert.equal(mira(deBancos(['galicia', 'bbva']), ['galicia', 'bbva'], t).tengo, true); // con BBVA puede
  assert.equal(mira(deBancos([]), ['galicia', 'modo'], t).tengo, false);
  assert.equal(mira(deBancos([]), ['galicia', 'bbva'], t).tengo, true);
  // Lo de siempre, sin detalle.
  assert.equal(mira(deBancos(['macro']), ['galicia']).tengo, false);
  assert.equal(mira(deBancos(['macro']), ['modo']).tengo, null);
  assert.equal(mira(deBancos(['macro']), ['modo', 'galicia']).tengo, false);
  assert.equal(mira(deBancos([]), ['modo']).tengo, true);
  assert.equal(mira(deBancos([]), ['uala']).tengo, false);
});

test('promos de una tarjeta (Visa): alcanza con tener una de crédito de cualquier banco', () => {
  const x = p('visa', ['visa', 'credito']);
  assert.equal(mira(x, ['galicia'], con({ galicia: { tipos: ['credito'], marcas: ['visa'] } })).tengo, true);
  assert.equal(mira(x, ['galicia'], con({ galicia: { tipos: ['credito'], marcas: ['amex'] } })).tengo, false);
  assert.equal(mira(p('visa', ['visa', 'debito']), ['galicia'], con({ galicia: { tipos: ['credito'], marcas: ['visa'] } })).tengo, false);
});

test('buscar y portada: respetan el detalle y dicen por qué no', () => {
  const promos = [p('galicia', ['credito'], { comercio: 'Uno', descuentoPct: 50 }), p('galicia', ['debito'], { comercio: 'Dos' }), p('galicia', [], { comercio: 'Tres' })];
  const op = { fecha: HOY, bancos: ['galicia'], tarjetas: con({ galicia: { tipos: ['debito'] } }) };
  assert.equal(buscar(promos, op).hoyTuyas, 2);
  assert.equal(buscar(promos, { ...op, tarjetas: null }).hoyTuyas, 3);
  assert.deepEqual(buscar(promos, { ...op, soloMios: true }).resultados.map((x) => x.comercio).sort(), ['Dos', 'Tres']);
  const uno = buscar(promos, op).resultados.find((x) => x.comercio === 'Uno');
  assert.equal(uno.falta, 'Pide crédito'); assert.equal(uno.pideTarjeta, 'Pide crédito');
  const r = portada(promos, op);
  assert.ok(!r.mejores.some((x) => x.comercio === 'Uno'));
  assert.equal(r.mas.find((x) => x.comercio === 'Uno').loTengo, false); // no se pierde: va al final
});

test('portada: lo exclusivo que sí tenés recupera su lugar', () => {
  const promos = [p('macro', ['credito'], { comercio: 'Selecta', condiciones: 'Exclusivo Macro Selecta.', pts: 30 }), p('macro', ['credito'], { comercio: 'Común', pts: 40 })];
  const primera = (segmentos) => portada(promos, { fecha: HOY, bancos: ['macro'], tarjetas: con({ macro: { tipos: ['credito'], segmentos } }) }).mejores[0].comercio;
  assert.equal(primera(['Selecta']), 'Selecta');
  assert.equal(primera(undefined), 'Común');
});

test('requisitos: Sorpresa, planes de Brubank y Éminent Black', () => {
  const pide = (condiciones) => requisitos({ titulo: '20%', condiciones }).find((r) => r.tipo === 'segmento')?.texto;
  assert.equal(pide('Beneficio exclusivo para clientes suscriptos a Sorpresa Santander.'), 'Solo clientes o tarjetas Sorpresa');
  assert.equal(pide('Exclusivo Plan Ultra. Todos los días.'), 'Solo clientes o tarjetas Plan Ultra');
  assert.equal(pide('Pagando sin contacto, eligiendo tus Tarjetas Éminent Black. Tope de reintegro: $60.000.'), 'Solo clientes o tarjetas Eminent');
  assert.equal(pide('Pagando con MODO, eligiendo tus Tarjetas Galicia. Tope.'), undefined);
});

test('perfil: valida lo guardado y aguanta cualquier cosa', () => {
  for (const x of [null, undefined, 'x', 5, [], {}, { bancos: 'no' }, { bancos: { galicia: null } }, { bancos: { '<b>': { tipos: ['credito'] } } }]) assert.deepEqual(validarTarjetas(x), { bancos: {} });
  assert.deepEqual(validarTarjetas({ bancos: { galicia: { tipos: ['credito', 'x'], marcas: ['visa', '4509'], segmentos: ['Eminent', '<img>', '4509953566233704'], numero: '4509' } }, cobra: ['galicia', 3], jubilado: 'si' }),
    { bancos: { galicia: { tipos: ['credito'], marcas: ['visa'], segmentos: ['Eminent'] } }, cobra: ['galicia'] });
  assert.deepEqual(validarTarjetas({ bancos: { bbva: { tipos: ['debito'], marcas: ['visa'] } } }).bancos.bbva, { tipos: ['debito'] }); // sin crédito no hay marca
  assert.equal(hayDetalle({ bancos: {} }), false);
  assert.equal(hayDetalle({ bancos: {}, jubilado: false }), true);
});

test('perfil: sacar un banco se lleva su detalle', () => {
  const t = { bancos: { galicia: { tipos: ['credito'] }, bbva: { tipos: ['debito'] } }, cobra: ['galicia'], jubilado: true };
  assert.deepEqual(soloDeBancos(t, ['bbva']), { bancos: { bbva: { tipos: ['debito'] } }, jubilado: true });
  assert.deepEqual(soloDeBancos({ ...t, cobra: [] }, ['bbva']).cobra, []);
});

test('perfil: resumen', () => {
  assert.equal(resumenTarjetas({ bancos: { bbva: { tipos: ['debito'] }, galicia: { tipos: ['credito'], marcas: ['visa'], segmentos: ['Eminent'] }, macro: { segmentos: [] } } }, ENTIDADES), 'Galicia: crédito Visa, Eminent · BBVA: débito');
});

test('privacidad: el detalle no entra en lo que se sincroniza con la cuenta', () => {
  const nada = { bancos: [], compras: [], cobro: [] };
  const r = resolver({ ...nada, bancos: ['galicia'] }, { ...nada, bancos: ['bbva'] }, { primeraVez: true });
  assert.deepEqual(Object.keys(r.perfil).sort(), ['bancos', 'cobro', 'compras']);
});

const promosChat = [
  p('galicia', ['credito'], { comercio: 'Coto', descuentoPct: 40 }), p('galicia', ['debito'], { comercio: 'Coto', descuentoPct: 15 }), p('galicia', [], { comercio: 'Coto', descuentoPct: 25 }),
  p('bbva', ['credito'], { comercio: 'Shell', rubro: 'combustible', descuentoPct: 10 }),
];
const chat = crearAsistente(promosChat, []);
async function charla(frases, op = {}) {
  let ctx = null; let r;
  for (const f of frases) { r = await chat.responder(f, ctx, { hoy: HOY, bancos: [], ...op }); ctx = r.ctx; }
  return r;
}
const pct = (r) => r.promos.map((x) => x.descuentoPct);

test('chat: usa las tarjetas del perfil', async () => {
  const op = { bancos: ['galicia', 'bbva'], tarjetas: con({ galicia: { tipos: ['debito'] }, bbva: { tipos: ['debito'] } }) };
  assert.deepEqual(pct(await charla(['coto'], op)), [25, 15]);
  assert.deepEqual(pct(await charla(['coto con galicia'], op)), [25, 15]);
  assert.equal((await charla(['coto'], { bancos: ['galicia'] })).promos.length, 3);
  assert.match((await charla(['cargar nafta'], op)).texto, /Con las tarjetas de tu perfil no hay promos.*pide crédito: 10% en Shell con BBVA/);
});

test('chat: "no tengo crédito" vale para toda la charla y no esconde lo que no se sabe', async () => {
  const r = await charla(['no tengo credito', 'coto'], { bancos: ['galicia'] });
  assert.deepEqual(pct(r), [15, 25]); // primero la que seguro va
  assert.match(r.texto, /sin tarjeta de crédito/);
  assert.match((await charla(['no tengo credito', 'tengo credito'])).texto, /cuento también las que piden tarjeta de crédito/);
  assert.equal((await charla(['no tengo tarjeta de credito', 'tengo credito', 'coto'], { bancos: ['galicia'] })).promos.length, 3);
});

test('entiende "Solo clientes Macro Selecta", como lo escribe el cartel de mi semana', () => {
  const p = { entidad: 'modo', medios: [], requisitos: [{ tipo: 'segmento', texto: 'Solo clientes Macro Selecta' }] };
  const con = (segmentos) => ({ bancos: { macro: { tipos: ['credito'], segmentos } } });
  assert.equal(revisar(p, con([]), 'macro').falta, 'Solo Selecta');
  assert.equal(revisar(p, con(['Selecta']), 'macro').falta, '');
  assert.equal(revisar(p, { bancos: {} }, 'macro').falta, '');
});
