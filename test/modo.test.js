import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  info, extraerPromo, convertir, leerDias, leerMedios, inferirBancos, mesDelSlug, slugsDelSitemap, planificar,
} from '../src/fuentes/modo.js';

// Recorte real de https://www.modo.com.ar/promos/carrefour-dic26 (dic-2026), sin imágenes.
const carrefour = {
  card: { type: 'cashback', content: { row: [{ text: 'Carrefour Hiper, Market y Express' }, { text: '10% de reintegro' }] } },
  meta: { search_tags: ['carrefour', 'hiper', 'market', 'express', 'supermercados', 'miercoles', '10%', 'reintegro', 'presencial', 'SEG_GPS'] },
  sections: { tyc: { contents: [{ content_type: 'text', title: '', description: '$59' }] } },
  promotion: {
    id: '918ddc88-f12e-4993-8d40-fa2fc87d63a0', slug: 'carrefour-dic26', title: 'Carrefour Hiper, Market y Express',
    description: '10% de reintegro en Carrefour Hiper, Market y Express', short_description: '2612-Carrefour-Hiper-Market-Express-Presencial-10off',
    status: 'active', calculated_status: 'running', days_of_week: 'X', start_date: '2026-12-23', stop_date: '2026-12-30',
    daily_start_time: '00:00:00', daily_stop_time: '23:59:00', payment_flow: 'instore', where: 'Consultá los locales adheridos',
  },
  trigger_params: {
    credit_list: ['american_express', 'cabal', 'confiable', 'dinners_club', 'maestro', 'master', 'visa'],
    debit_list: ['cabal', 'dinners_club', 'maestro', 'master', 'visa'],
    apply_to_credit: true, apply_to_debit: true, apply_to_pct: false,
    min_amount: 20000, cap_transaction: 0, cap_amount_period: 10000, cap_period: 'month', cap_type: 'bank', installments: [],
  },
  installments: [],
  refund_caps: { offer_caps: [] },
};

// Recorte real de /promos/2612-macro-presencial-instore-nfc-physical-card-25off-12csi-443e49da.
const macro = {
  card: { type: 'cashback', content: { row: [{ text: 'PASEO DEL SOL' }, { text: '25% y hasta 12 cuotas sin interés' }] } },
  meta: { search_tags: ['SEG_P', 'LISTA_PAPANOEL26'] },
  promotion: {
    id: '970f3b42-b79a-4d26-ae98-e8538c32b18a', slug: '2612-macro-presencial-instore-nfc-physical-card-25off-12csi-443e49da',
    title: 'PASEO DEL SOL', description: 'SEG_P', short_description: '2612-Macro-TC54930-PaseoDelSol-Presencial-25off-12csi',
    days_of_week: 'LMXJVSD', start_date: '2026-12-18', stop_date: '2026-12-23', daily_start_time: '00:00:00', daily_stop_time: '23:59:59',
    payment_flow: 'instore,instore_nfc,physical-card', where: 'PASEO DEL SOL',
  },
  trigger_params: {
    credit_list: ['master', 'visa'], debit_list: [], apply_to_credit: true, apply_to_debit: false, apply_to_pct: false,
    installments: [1, 2, 3, 6, 12].map((n) => ({ type: 'sin_interes', number: n })),
    min_amount: 0, cap_transaction: 0, cap_amount_period: 0, cap_period: '', cap_type: '',
  },
  tyc: '<p>CON LAS TARJETAS DE CRÉDITO MASTERCARD PLATINUM Y VISA PLATINUM DE LOS BANCOS DEL GRUPO MACRO.</p>',
};

/** Arma una página como la de MODO: el payload RSC va partido en varios self.__next_f.push. */
function pagina(promo, tyc) {
  const rsc = `54:["$","$L58",null,${JSON.stringify({ promotion: promo, slug: promo.promotion.slug })}]\n59:T${Buffer.byteLength(tyc).toString(16)},${tyc}`;
  const mitad = Math.floor(rsc.length / 2);
  const push = (s) => `<script>self.__next_f.push([1,${JSON.stringify(s)}])</script>`;
  return `<html><body>${push(rsc.slice(0, mitad))}${push(rsc.slice(mitad))}</body></html>`;
}

test('modo: info', () => {
  assert.equal(info.id, 'modo');
  assert.equal(info.entidad, 'modo');
  assert.ok(info.pausaMs >= 1000);
});

test('modo: extraerPromo lee el payload embebido y resuelve los legales', () => {
  const x = extraerPromo(pagina(carrefour, '<p>Válido con Banco Galicia y Banco Macro. Tope $10.000.</p>'));
  assert.equal(x.promotion.slug, 'carrefour-dic26');
  assert.equal(x.trigger_params.cap_amount_period, 10000);
  assert.match(x.tyc, /Banco Galicia y Banco Macro/);
});

test('modo: página sin promo (vencida o inexistente) -> null', () => {
  assert.equal(extraerPromo('<html><script>self.__next_f.push([1,"0:[\\"$\\",\\"div\\",null,{}]"])</script></html>'), null);
  assert.equal(extraerPromo(''), null);
});

test('modo: convertir reintegro con tope mensual por banco', () => {
  const p = convertir({ ...carrefour, tyc: '' });
  assert.equal(p.id, 'modo:carrefour-dic26');
  assert.equal(p.entidad, 'modo');
  assert.equal(p.fuente, 'modo');
  assert.equal(p.comercio, 'Carrefour Hiper, Market y Express');
  assert.equal(p.rubro, 'supermercados');
  assert.equal(p.titulo, '10% de reintegro');
  assert.equal(p.descuentoPct, 10);
  assert.equal(p.cuotas, null);
  assert.deepEqual(p.tope, { monto: 10000, frecuencia: 'Mensual' });
  assert.deepEqual(p.dias, [3]);
  assert.equal(p.desde, '2026-12-23');
  assert.equal(p.hasta, '2026-12-30');
  assert.deepEqual(p.medios.sort(), ['amex', 'cabal', 'credito', 'debito', 'maestro', 'mastercard', 'qr-modo', 'visa']);
  assert.equal(p.condiciones, 'Compra mínima $20.000. Tope por banco.');
  assert.equal(p.url, 'https://www.modo.com.ar/promos/carrefour-dic26');
  assert.equal(p.meta.slug, 'carrefour-dic26');
});

test('modo: convertir descuento + cuotas, banco desde slug/legales', () => {
  const p = convertir(macro);
  assert.equal(p.id, `modo:${macro.promotion.slug}`);
  assert.equal(p.descuentoPct, 25);
  assert.equal(p.cuotas, 12);
  assert.equal(p.tope, null);
  assert.deepEqual(p.dias, []);
  assert.deepEqual(p.medios.sort(), ['credito', 'mastercard', 'nfc', 'qr-modo', 'tarjeta-fisica', 'visa']);
  assert.deepEqual(p.meta.bancos, ['macro']);
  assert.match(p.condiciones, /Bancos: macro/);
  assert.doesNotMatch(p.condiciones, /Dónde/); // where == comercio
});

test('modo: solo cuotas -> sin porcentaje', () => {
  const p = convertir({
    ...macro,
    card: { type: 'installments', content: { row: [{ text: 'Farmacity' }, { text: '6 cuotas sin interés' }] } },
    trigger_params: { ...macro.trigger_params, installments: [] },
  });
  assert.equal(p.descuentoPct, null);
  assert.equal(p.cuotas, 6);
});

test('modo: días, medios y bancos', () => {
  assert.deepEqual(leerDias('X'), [3]);
  assert.deepEqual(leerDias('LV'), [1, 5]);
  assert.deepEqual(leerDias('LMXJVSD'), []);
  assert.deepEqual(leerDias(''), []);
  assert.deepEqual(leerMedios({ promotion: { payment_flow: 'online' }, trigger_params: { apply_to_pct: true } }), ['online', 'dinero-en-cuenta']);
  assert.deepEqual(inferirBancos('10off-farmacias-jubilados-tdbna-abr24'), ['nacion']);
  assert.deepEqual(inferirBancos('18-tiendacredicoop-credicoop-dic26'), ['credicoop']);
  assert.deepEqual(inferirBancos('carrefour-dic26'), []);
});

test('modo: mes del slug', () => {
  assert.equal(mesDelSlug('carrefour-dic26'), 202612);
  assert.equal(mesDelSlug('changomas-noviembre26'), 202611);
  assert.equal(mesDelSlug('2611-macro-macowens-6csi'), 202611);
  assert.equal(mesDelSlug('6-jetsmart-galicia-sept26'), 202609);
  assert.equal(mesDelSlug('paxapoga-nivel-3-2026-12'), 202612);
  assert.equal(mesDelSlug('20-bsf-semana-jul23'), 202307);
  assert.equal(mesDelSlug('reencontrate-con-bna'), null);
});

test('modo: sitemap', () => {
  const xml = `<urlset><url><loc>https://www.modo.com.ar/promos</loc></url>
    <url><loc>https://www.modo.com.ar/promos/carrefour-dic26</loc></url>
    <url><loc>https://www.modo.com.ar/promos/20-bsf-semana-jul23</loc></url></urlset>`;
  assert.deepEqual(slugsDelSitemap(xml), ['carrefour-dic26', '20-bsf-semana-jul23']);
});

test('modo: planificar prioriza destacadas y recientes, recuerda vencidas', () => {
  const hoy = '2026-12-24';
  const vigente = { id: 'modo:vieja-nov26', hasta: '2027-01-31', meta: { slug: 'vieja-nov26', revisadaEl: '2026-12-22' } };
  const paraRevisar = { id: 'modo:otra-oct26', hasta: '2027-01-31', meta: { slug: 'otra-oct26', revisadaEl: '2026-12-01' } };
  const { cola, reusar } = planificar({
    slugs: ['20-bsf-semana-jul23', 'nueva-dic26', 'vieja-nov26', 'otra-oct26', 'muerta-nov26', 'vencio-dic26', 'destacada-abr24'],
    destacadas: new Set(['destacada-abr24']),
    anteriores: new Map([[vigente.id, vigente], [paraRevisar.id, paraRevisar]]),
    vistos: { 'muerta-nov26': { estado: 'muerta', el: '2026-12-01' }, 'vencio-dic26': { estado: 'vencida', hasta: '2026-12-10', el: '2026-12-11' } },
    hoy,
  });
  assert.deepEqual(reusar.map((p) => p.meta.slug), ['vieja-nov26', 'otra-oct26']);
  assert.deepEqual(cola.map((c) => c.slug), ['destacada-abr24', 'nueva-dic26', 'otra-oct26', '20-bsf-semana-jul23', 'vencio-dic26']);
});
