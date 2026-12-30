import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarTitulo, conDetalle, diasEnTexto, leerTope, leerValor, limpio, rubroDe, textoNext } from '../src/fuentes/clubes.js';
import * as clarin from '../src/fuentes/clarin365.js';
import * as nacion from '../src/fuentes/clublanacion.js';
import * as lavoz from '../src/fuentes/clublavoz.js';
import * as gaceta from '../src/fuentes/clublagaceta.js';
import * as eldia from '../src/fuentes/clubeldia.js';
import { EN_PAUSA, FUENTES } from '../src/fuentes/index.js';
import { ENTIDADES, RUBROS } from '../src/modelo.js';
import { sincronizar } from '../src/sincronizar.js';
import { loTengo } from '../src/consulta.js';
import { requisitos } from '../src/requisitos.js';
import { puntuar } from '../src/portada-datos.js';
import { leerBancos } from '../src/asistente.js';

const CLUBES = ['clarin365', 'clublanacion', 'clublavoz', 'clublagaceta', 'clubeldia'];
const sinPausa = async () => {};

// ---- Páginas de ejemplo, recortadas (dic-2026)
const empresa = (o) => ({ id: 1, companyName: 'Munchi´s', category: 'Heladerías', subcategory: 'Heladerías', published: true, benefitTitles: '20%', benefitDescriptions: '20% de descuento.', companySlug: 'munchis', categorySlug: 'heladerias', subcategorySlug: 'heladerias', companyType: 'Beneficio', applyDays: ['Todos los días'], cardApply: ['365', '365-plus'], benefitClassic: ['20%'], benefitPlus: ['20%'], provinces: ['CAPITAL FEDERAL', 'CORDOBA'], ...o });

const beneficioLN = (o) => ({ id: 'd4bca33a', type_benefit: '20%', title: "¡De descuento sobre el total de la factura en App McDonald's!", description: 'Ingresá el código en la App.', legal: 'Beneficio válido para socios Classic, Premium y Black.', validity: { date_from: '01/07/2026', date_to: '30/06/2027' }, promocode: true, program_name: ['Black', 'Premium', 'Classic'], weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], transactionType: 'Online', ...o });
const paginaLN = (list, crmid = 'A10300') => `<script>window.__PRELOADED_STATE__ = ${JSON.stringify({ accountReducer: { crmid, name: "MCDONALD'S", category: { name: 'Gastronomía' }, subcategory: { name: 'Comidas rápidas' }, benefits: { list } }, otro: {} })}</script>`;

const next = (s) => `<script>self.__next_f.push(${JSON.stringify([1, s])})</script>`;
const DIAS = (...d) => d.map((day) => ({ letter: 'X', day }));
const TODOS = DIAS('lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo');
const tiendaLV = (promotions, extra = '') => next(`${extra}5:["$","$L1",null,{"initialStore":${JSON.stringify({ id: 'O93260847', name: "MC DONALD'S", category: { name: 'Gastronomía' }, termsConditions: 'Válido para socios.', promotions, offices: [{ name: 'Alberdi' }, { name: 'Patio Olmos' }] })}}]`);
const listaLV = (ids, { total = ids.length, lastPage = 1 } = {}) => next(`5:["$","$Lf",null,{"initialData":${JSON.stringify({ promotions: ids.map((id) => ({ id, discount: 20, store: { slug: 'x', name: 'X' } })), total, lastPage })}}]`);

const tarjetaLG = (id, nombre, valor, dias) => `<a href="https://club.lagaceta.com.ar/beneficio/${id}/x" class="card big"><div class="image"><div class="discount">${valor}</div></div><div class="text"><h3>${nombre}</h3><p>${dias}</p></div></a>`;
const beneficioLG = `<div class="promo"><div class="percent">15%</div><h3><i></i><b>Lunes y Miércoles.</b>Válido hasta 31/12/26</h3><p>15% los días lunes y miércoles</p></div><div class="info"><div class="terms visible"><p>15% en Jumbo<br/></p></div>
<div class="txt"><p><b>Portal Tucuman - Lc 1001 <!--<span>300mts</span>--></b><br/>San Miguel de Tucumán</p></div><div class="terms js-terms"><p>DESCUENTO VÁLIDO DESDE EL 13/07/2026 HASTA EL 31/12/26. Tope de $10.000 por mes.</p></div></div>`;

const listaED = (ids, paginas = 1) => ids.map((id) => `<a href="/beneficios/ficha?id=${id}" class="thumbnail well"><div class="caption"><h4>Casa ${id}</h4><p class="rubro">Restaurante</p><p class="sticker">20 %</div></a>`).join('') + Array.from({ length: paginas }, (_, i) => `<a href="/Home/Buscar?page=${i + 1}">`).join('');
const fichaED = '<h1 id="lbComercio">Estancia Santo Domingo</h1><h4 id="lbdetalle">Restaurante</h4><label id="lbBeneficio" class="r">Descuento 20 %</label><label id="lbdetalle">EFECTIVO</label><small>Bases y Condiciones</small><br><small>No acumulable</small></address><label id="lbDias">Martes, Mi&#233;rcoles y Jueves </label><label id="lbDireccion">13 Y 61 </label><label id="lbLocalidadPcia">LA PLATA</label>';

/** Reemplaza fetch por respuestas fijas: { 'parte de la url': texto | número de error }. */
async function conRed(respuestas, f) {
  const original = globalThis.fetch;
  const pedidos = [];
  globalThis.fetch = async (url, op) => {
    pedidos.push({ url: String(url), ...op });
    const r = Object.entries(respuestas).find(([k]) => String(url).includes(k))?.[1];
    const v = typeof r === 'function' ? r(op) : r;
    return typeof v === 'string' ? new Response(v) : new Response('', { status: v ?? 404 });
  };
  try { return { r: await f(), pedidos }; } finally { globalThis.fetch = original; }
}

// ---- Lo que comparten
test('un 2x1 no es 50%, y la segunda unidad o un regalo tampoco son un descuento directo', () => {
  assert.deepEqual(leerValor('2x1 en entradas'), { valor: '2x1', pct: null });
  assert.deepEqual(leerValor('2 x 1 en entradas'), { valor: '2x1', pct: null });
  assert.deepEqual(leerValor('3X2'), { valor: '3x2', pct: null });
  assert.equal(leerValor('50% en la segunda unidad').pct, null);
  assert.equal(leerValor('100% de regalo').pct, null);
  assert.deepEqual(leerValor('20 % de descuento'), { valor: '20%', pct: 20 });
  assert.deepEqual(leerValor('35%de descuento'), { valor: '35%', pct: 35 });
  assert.deepEqual(leerValor('Regalo'), { valor: null, pct: null });
  assert.equal(leerValor('cancha de 7 x 4 metros, 10% off').valor, '7x4'); // raro, pero nunca inventa un porcentaje
});

test('días: lo que dice la excepción no cuenta, y sin días devuelve null', () => {
  assert.deepEqual(diasEnTexto('20% de descuento, los días martes, sábados y domingos.'), [2, 6, 7]);
  assert.deepEqual(diasEnTexto('de lunes a jueves'), [1, 2, 3, 4]);
  assert.deepEqual(diasEnTexto('2x1 todos los días, EXCEPTO en Palermo que será de Lunes a Jueves.'), []);
  assert.deepEqual(diasEnTexto('todos los miércoles'), [3]);
  assert.equal(diasEnTexto('20% en el total'), null);
  assert.equal(diasEnTexto('15% de descuento. No válido los sábados.'), null);
});

test('tope, título, texto y rubro', () => {
  assert.deepEqual(leerTope('Tope de $8.000 por mes.'), { monto: 8000, frecuencia: 'Mensual' });
  assert.equal(leerTope('Sin tope. Precio $500'), null);
  assert.equal(armarTitulo('10%', 'En combustible INFINIA.'), '10% de descuento en combustible INFINIA');
  assert.equal(armarTitulo('20%', '¡De descuento sobre el total!'), '20% de descuento sobre el total');
  assert.equal(armarTitulo('2x1', 'En entradas'), '2x1 en entradas');
  assert.equal(armarTitulo(null, ''), 'Beneficio especial');
  assert.equal(limpio('<p>Caf&eacute; &amp; m&#225;s</p>'), 'Café & más');
  assert.equal(rubroDe(['Cuidado Personal'], 'Awa'), 'belleza');
  assert.equal(rubroDe(['Farmacias y perfumerías', 'Bienestar'], 'TKL'), 'farmacia');
  assert.equal(textoNext('1b:null\n1c:T7,Válido5:[]', '$1c'), 'Válido');
  assert.equal(textoNext('', '$undefined'), '');
});

test('detalle: pide los nuevos primero, respeta el máximo, y si falla conserva lo anterior', async () => {
  const vieja = (clave, detalleEl, lista = '') => [`x:${clave}`, { id: `x:${clave}`, titulo: 'vieja', verificadaEl: 'v', creadaEl: 'c', huella: 'h', meta: { clave, lista, detalleEl } }];
  const anteriores = new Map([vieja('a', '2026-12-01'), vieja('b', '2026-12-29'), vieja('c', '2026-12-29', 'otra')]);
  const pedidos = [];
  const item = (clave, falla) => ({ clave, pedir: async () => { pedidos.push(clave); if (falla) throw new Error('caída'); return [{ id: `x:${clave}`, titulo: 'nueva' }]; } });
  const op = { anteriores, nombre: 'x', pausaMs: 0, maxDetalles: 10, diasRepaso: 15, hoy: new Date('2026-12-30T12:00:00Z'), pausa: sinPausa };
  const { promos } = await conDetalle([item('a'), item('b'), item('c', true), item('d')], op);
  assert.deepEqual(pedidos, ['c', 'd', 'a']); // cambió, nuevo y repaso; "b" está al día
  assert.deepEqual(promos.map((p) => [p.id, p.titulo]), [['x:a', 'nueva'], ['x:b', 'vieja'], ['x:c', 'vieja'], ['x:d', 'nueva']]);
  assert.equal(promos[1].verificadaEl, undefined);
  pedidos.length = 0;
  await conDetalle([item('a'), item('d'), item('e')], { ...op, maxDetalles: 1 });
  assert.deepEqual(pedidos, ['d']);
  await assert.rejects(conDetalle(['1', '2', '3', '4', '5', '6', '7'].map((c) => item(c, true)), op), /ningún detalle/);
  assert.equal(pedidos.length, 6); // se rinde a las cinco fallas seguidas
});

// ---- Clarín 365
test('Clarín 365: cada credencial es una promo aparte, con ids estables', () => {
  const l = clarin.convertir(empresa({ benefitTitles: '25% de descuento,20% de descuento', benefitDescriptions: '25% de descuento en 1/2 y 1/4, con todos los medios de pago.,20% de descuento en 1/2 y 1/4.', benefitClassic: ['20%'], benefitPlus: ['25%'] }));
  assert.deepEqual(l.map((p) => [p.id, p.descuentoPct]), [['clarin365:1-25-plus', 25], ['clarin365:1-20-clasica', 20]]);
  assert.deepEqual(requisitos(l[0]), [{ tipo: 'segmento', texto: 'Solo con credencial 365 Plus' }]);
  assert.deepEqual(requisitos(l[1]), []);
  assert.equal(l[0].hasta, null);
  assert.match(l[0].condiciones, /Locales en: Capital Federal, Cordoba\./);
});

test('Clarín 365: junta lo repetido, separa por días y toma el valor del título si el texto no lo trae', () => {
  const [a, b, ...resto] = clarin.convertir(empresa({ benefitDescriptions: '20% de descuento en 1/2 kg.,20% en café, té y tortas.,20% los miércoles en cucuruchos.' }));
  assert.equal(resto.length, 0);
  assert.equal(a.titulo, '20% de descuento en 2 opciones');
  assert.deepEqual([b.id, b.dias], ['clarin365:1-20-d3', [3]]);
  const [c] = clarin.convertir(empresa({ benefitTitles: '2x1', benefitDescriptions: 'Válido para todos los eventos.', benefitClassic: ['2x1'], benefitPlus: ['2x1'] }));
  assert.deepEqual([c.id, c.descuentoPct, c.titulo], ['clarin365:1-2x1', null, '2x1 · Válido para todos los eventos']);
  const [d] = clarin.convertir(empresa({ cardApply: ['365-plus'], benefitClassic: [] }));
  assert.equal(d.id, 'clarin365:1-20-plus');
});

test('Clarín 365: si el total es mayor que lo que vino, la lectura es parcial', async () => {
  const items = [empresa({})];
  assert.equal((await conRed({ 'search/companies': JSON.stringify({ total: 1, items }) }, () => clarin.leer())).r.completa, true);
  assert.equal((await conRed({ 'search/companies': JSON.stringify({ total: 9, items }) }, () => clarin.leer())).r.completa, false);
  await assert.rejects(conRed({ 'search/companies': '{"items":[]}' }, () => clarin.leer()), /no devolvió comercios/);
});

// ---- Club La Nación
test('Club La Nación: vigencia, días, código y credencial', () => {
  const u = 'https://club.lanacion.com.ar/x-A10300';
  const [p, black, dos] = nacion.leerComercio(paginaLN([beneficioLN({}), beneficioLN({ id: 'b', program_name: ['Black'], weekdays: ['friday', 'monday'], title: 'En tiendas' }), beneficioLN({ id: 'c', type_benefit: '2x1', title: 'En entradas', description: '' })]), u);
  assert.deepEqual([p.id, p.titulo, p.descuentoPct, p.dias, p.desde, p.hasta, p.rubro], ['clublanacion:A10300-d4bca33a', "20% de descuento sobre el total de la factura en App McDonald's", 20, [], '2026-07-01', '2027-06-30', 'gastronomia']);
  assert.match(p.condiciones, /código que da el club/);
  assert.ok(!requisitos(p).some((r) => r.tipo === 'segmento')); // "Classic, Premium y Black" son todas
  assert.deepEqual([black.dias, requisitos(black)[0].texto], [[1, 5], 'Solo con credencial Black']);
  assert.deepEqual([dos.titulo, dos.descuentoPct], ['2x1 en entradas', null]);
  assert.throws(() => nacion.leerComercio('<html>otra cosa</html>', u), /no trae los beneficios/);
  assert.deepEqual(nacion.leerComercio(paginaLN([]), u), []);
});

test('Club La Nación: el mapa del sitio repite comercios y no se piden dos veces', () => {
  const loc = (c) => `<loc>https://club.lanacion.com.ar/beneficios/${c}/descuentos-en-ypf-A10677</loc>`;
  assert.deepEqual(nacion.leerMapa(loc('a') + loc('b')).map((x) => x.clave), ['A10677']);
});

// ---- Club La Voz
test('Club La Voz: el 2x1 cargado como 50 y el regalo cargado como 100 no son porcentajes', () => {
  const l = lavoz.leerComercio(tiendaLV([
    { id: '', description: '<p>2x1 en postres Sundae</p>', termsConditions: '$1c', discount: 50, sinceDate: null, limitDate: '2027-12-31', daysApplied: TODOS, tipo_descuento: 'porcentaje' },
    { id: 'u2', description: 'En combos', termsConditions: '.', discount: 30, sinceDate: '2024-05-29', limitDate: '2027-12-29', daysApplied: DIAS('lunes', 'miércoles'), tipo_descuento: 'porcentaje' },
    { id: 'u3', description: 'Llevate un café gratis', termsConditions: '', discount: 100, sinceDate: null, limitDate: null, daysApplied: [], tipo_descuento: 'porcentaje' },
  ], '1c:T10,Tope de $3.000.\n'), 'https://x');
  assert.deepEqual(l.map((p) => [p.id, p.descuentoPct, p.titulo]), [['clublavoz:O93260847-base', null, '2x1 en postres Sundae'], ['clublavoz:O93260847-u2', 30, '30% de descuento en combos'], ['clublavoz:O93260847-u3', null, 'Llevate un café gratis']]);
  assert.deepEqual([l[1].dias, l[1].desde, l[1].hasta, l[2].hasta], [[1, 3], '2024-05-29', '2027-12-29', null]);
  assert.equal(l[0].tope.monto, 3000);
  assert.match(l[1].condiciones, /Válido para socios\. Locales: Alberdi, Patio Olmos\./);
  assert.throws(() => lavoz.leerComercio('<html></html>', 'x'), /no trae las promos/);
});

test('Club La Voz: el comercio de prueba del sitio no entra', () => {
  assert.deepEqual(lavoz.leerListado(listaLV(['A', 'B']).replace('name\\":\\"X', 'name\\":\\"PRUEBAS LA VOZ')).comercios.map((c) => c.clave), ['B']);
});

test('Club La Voz: si el paginado se corta o repite, no se borra lo que había', async () => {
  const promo = { id: '', description: 'En todo', discount: 20, daysApplied: TODOS };
  const { r } = await conRed({ 'page=1': listaLV(['A', 'B'], { total: 4, lastPage: 2 }), 'page=2': listaLV(['A', 'B'], { total: 4, lastPage: 2 }), '/promociones/': tiendaLV([promo]) }, () => lavoz.leer({ pausaMs: 0 }));
  assert.equal(r.completa, false);
  const previa = { id: 'clublavoz:Z-base', fuente: 'clublavoz', hasta: null };
  const { promos } = sincronizar([previa], 'clublavoz', r.promos, { hoy: '2026-12-30', ahora: '2026-12-30T12:00:00Z', completa: r.completa });
  assert.ok(promos.some((p) => p.id === previa.id));
});

// ---- Club La Gaceta
test('Club La Gaceta: listado, "ver más" y detalle', async () => {
  const xml = '<loc>https://club.lagaceta.com.ar/beneficios/1/supermercados</loc>';
  const pagina = `<a href="https://club.lagaceta.com.ar/beneficio/99/publicidad"></a><div id="listCont">${tarjetaLG(7130, 'Jumbo', '15%', 'Lunes y Miércoles.')}</div><input id="pagination" value="3">`;
  const { r, pedidos } = await conRed({
    'sitemap-categories': xml, '/beneficios/1/': pagina,
    ver_mas: ({ body }) => JSON.stringify(body.get('pagina') === '2' ? { status: true, html: tarjetaLG(8, 'Salute', '2x1', 'Todos los días') } : { status: false, html: '' }),
    '/beneficio/': beneficioLG,
  }, () => gaceta.leer({ pausaMs: 0 }));
  assert.equal(pedidos.filter((p) => p.url.includes('ver_mas')).length, 2);
  assert.deepEqual([r.promos.length, r.completa], [2, true]);
  const [p] = r.promos;
  assert.deepEqual([p.id, p.descuentoPct, p.dias, p.desde, p.hasta, p.tope], ['clublagaceta:7130', 15, [1, 3], '2026-07-13', '2026-12-31', { monto: 10000, frecuencia: 'Mensual' }]);
  assert.match(p.condiciones, /Locales: Portal Tucuman - Lc 1001 San Miguel de Tucumán\./);
  assert.throws(() => gaceta.leerBeneficio('<html></html>', {}), /no trae el beneficio/);
});

// ---- Club El Día
test('Club El Día: ficha y paginado cortado', async () => {
  const [p] = eldia.leerFicha(fichaED, { id: '1018', nombre: 'x', rubro: 'Restaurante' });
  assert.deepEqual([p.id, p.comercio, p.titulo, p.descuentoPct, p.dias, p.rubro], ['clubeldia:1018', 'Estancia Santo Domingo', '20% de descuento', 20, [2, 3, 4], 'gastronomia']);
  assert.equal(p.condiciones, 'Efectivo. No acumulable. Local: 13 Y 61, LA PLATA.');
  const { r } = await conRed({ 'page=1': listaED([1, 2], 2), 'page=2': '<html>mantenimiento</html>', ficha: fichaED }, () => eldia.leer({ pausaMs: 0 }));
  assert.deepEqual([r.promos.length, r.completa], [2, false]);
});

// ---- En la app
test('los clubes sin permiso claro no se leen', () => {
  assert.deepEqual(CLUBES.filter((id) => id in FUENTES), ['clublavoz', 'clubeldia']);
});

test('los clubes están registrados como clubes, y sus promos no figuran como de un banco ni como de Telegram', () => {
  for (const id of CLUBES) {
    assert.equal((FUENTES[id] ?? EN_PAUSA[id]).info.entidad, id);
    assert.equal(ENTIDADES.find((e) => e.id === id)?.tipo, 'club');
  }
  const promos = [
    ...clarin.convertir(empresa({})), ...nacion.leerComercio(paginaLN([beneficioLN({})]), 'https://x'),
    ...lavoz.leerComercio(tiendaLV([{ id: 'a', description: 'En todo', discount: 20 }]), 'https://x'),
    ...gaceta.leerBeneficio(beneficioLG, { id: '1', nombre: 'Jumbo', url: 'https://x' }), ...eldia.leerFicha(fichaED, { id: '1' }),
  ];
  assert.deepEqual(promos.map((p) => p.entidad), CLUBES);
  for (const p of promos) {
    assert.ok(!('canal' in p));
    assert.equal(p.fuente, p.entidad);
    assert.ok(RUBROS.some((r) => r.id === p.rubro));
    assert.equal(loTengo(p, new Set(['galicia', 'nacion', 'modo', 'visa'])), false);
    assert.equal(loTengo(p, new Set([p.entidad])), true);
  }
});

test('el chat reconoce los clubes por sus nombres, sin confundir a Club La Nación con el banco', () => {
  const casos = { 'tengo clarin 365': 'clarin365', 'que hay con la tarjeta 365': 'clarin365', 'promos de club la nacion': 'clublanacion', 'con club ln': 'clublanacion', 'con club la voz': 'clublavoz', 'tengo club la gaceta': 'clublagaceta', 'promos del club el dia': 'clubeldia' };
  for (const [frase, id] of Object.entries(casos)) assert.deepEqual(leerBancos(frase).con, [id], frase);
  assert.deepEqual(leerBancos('tengo banco nacion').con, ['nacion']);
  assert.deepEqual(leerBancos('que hay para el dia sabado').con, []);
});

test('un club de una sola provincia no le gana la portada a uno nacional con la misma promo', () => {
  const p = { comercio: 'YPF', descuentoPct: 30 };
  assert.ok(puntuar({ ...p, entidad: 'clarin365' }) > puntuar({ ...p, entidad: 'clublavoz' }));
});
