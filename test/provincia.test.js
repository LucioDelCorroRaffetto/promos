import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertir, leerListado, fechaNet, leerTope, vigenciaDesdeLegal, info } from '../src/fuentes/provincia.js';

const HTML = `
<a  >
    <div class="callModalCDNI BEN_filterDiv vari dest" id="dia-1076" data-open="1" tabindex="0" aria-haspopup="true">
        <div class="tituloBeneficio">Al super con Cuenta DNI</div>
        <div class="BEN_CON_dias">
            Lunes
        </div>
        <div class="BEN_CON_nro">20</div>
    </div>
</a>
<a href=/web/CDNI_especial_localidades >
    <div class="callModalCDNI BEN_filterDiv vari dest" id="especiallocalidades-1069" data-open="1">
        <div class="tituloBeneficio">Disfrut&#225; de promociones exclusivas en tu localidad</div>
        <div class="BEN_CON_dias">Lunes a jueves</div>
    </div>
</a>`;

const DIA = {
  Rubros: [{ id: 27, nombre: 'Supermercados' }],
  Beneficio: {
    id: 1076, titulo: 'Al super con Cuenta DNI', subtitulo: '¡Los lunes no hay tope!', porcentaje: 20, bajada: '¡Activá NFC ahora!',
    legal: 'PROMOCIÓN VÁLIDA TODOS LOS LUNES COMPRENDIDOS ENTRE EL 1 DE OCTUBRE Y EL 31 DE DICIEMBRE DE 2026, AMBAS FECHAS INCLUSIVE. 1- 20% DE REINTEGRO, SIN TOPE, PARA LAS COMPRAS REALIZADAS DE MANERA PRESENCIAL A TRAVÉS DE CUENTA DNI CON TECNOLOGÍA SIN CONTACTO (NFC) UTILIZANDO TARJETAS VISA CRÉDITO, EN LOCALES DÍA%.',
    fecha_desde: '/Date(1790737200000)/', fecha_hasta: '/Date(1798513200000)/', url: 'dia', titulo_fecha: 'Lunes ', tipo: 1, oculto: 0, urlPagina: null,
  },
  Condiciones: [
    { texto: 'El beneficio no aplica a clientes que registran atraso en el pago de sus obligaciones con el Banco.', orden: 34 },
    { texto: '¿No tenés NFC? Ahorrás igual: 10% sin tope pagando con dinero en cuenta.', orden: 33 },
  ],
  Botones: [],
};

const GASTRO_1317 = {
  Rubros: [{ id: 32, nombre: 'Alimentos' }],
  Beneficio: {
    id: 1105, titulo: 'Cuenta DNI 13/17: ¡Date un gustito y ahorrá!', subtitulo: 'Todos los sábados y domingos', porcentaje: 35,
    bajada: 'Exclusivo para usuarios de Cuenta DNI de 13 a 17 años. Tope de reintegro: $10.000 por semana y por persona.',
    legal: 'PROMOCIÓN VÁLIDA TODOS LOS DÍAS SÁBADOS Y DOMINGOS DEL MES DE DICIEMBRE DE 2026, PARA LAS COMPRAS REALIZADAS CON LA FUNCIONALIDAD "PAGAR QR" DÉBITO EN CUENTA. NO APLICA A PAGOS CON QR DE MERCADO PAGO NI A LAS ABONADAS CON TARJETA DE CRÉDITO VISA.',
    fecha_desde: '/Date(1796266800000)/', fecha_hasta: '/Date(1798772400000)/', url: '1317gastronomia', titulo_fecha: 'Sábado y domingo', tipo: 1, oculto: 0, urlPagina: null,
  },
  Condiciones: [],
};

const CUOTAS = {
  Rubros: [{ nombre: 'Varios' }],
  Beneficio: {
    id: 1096, titulo: 'Tarjeteá con Cuenta DNI', subtitulo: 'Todos los días, en comercios adheridos', porcentaje: 3, tipo: 2,
    bajada: 'Adherí tus tarjetas de crédito y pagá, desde la app, mediante QR.',
    legal: 'COSTO FINANCIERO TOTAL NOMINAL ANUAL 0,00%. PROMOCIÓN VÁLIDA TODOS LOS DÍAS DESDE EL 1 HASTA EL 31 DE DICIEMBRE DE 2026, EN EL ÁMBITO DE CABA.',
    fecha_desde: '/Date(1793329200000)/', fecha_hasta: '/Date(1798772400000)/', url: 'tarjeteaconcuentadni', titulo_fecha: 'Todos los días', oculto: 0, urlPagina: null,
  },
  Condiciones: [],
};

test('provincia: info con la interfaz de las fuentes', () => {
  assert.equal(info.id, 'provincia');
  assert.equal(info.entidad, 'provincia');
  assert.ok(info.pausaMs >= 1000);
});

test('provincia: lee las tarjetas del HTML de beneficios', () => {
  const l = leerListado(HTML);
  assert.equal(l.length, 2);
  assert.deepEqual(l[0], { id: '1076', slug: 'dia', titulo: 'Al super con Cuenta DNI', diasTexto: 'Lunes', href: null });
  assert.equal(l[1].titulo, 'Disfrutá de promociones exclusivas en tu localidad');
  assert.equal(l[1].href, '/web/CDNI_especial_localidades');
});

test('provincia: fechas .NET, topes y vigencia del legal', () => {
  assert.equal(fechaNet('/Date(1798686000000)/'), '2026-12-31');
  assert.equal(fechaNet(null), null);
  assert.deepEqual(leerTope('Tope de reintegro: $8.000 por semana y por persona'), { monto: 8000, frecuencia: 'Semanal' });
  assert.deepEqual(leerTope('Tope de reintegro: hasta $7.000 por vigencia y por persona.'), { monto: 7000, frecuencia: 'Por vigencia' });
  assert.equal(leerTope('Sin texto'), null);
  assert.deepEqual(vigenciaDesdeLegal('Promoción válida los martes de diciembre del 2026, para compras'), { desde: '2026-12-01', hasta: '2026-12-31' });
  assert.deepEqual(vigenciaDesdeLegal('Promoción válida todos los viernes y sábados de noviembre y diciembre del 2026'), { desde: '2026-11-01', hasta: '2026-12-31' });
  assert.deepEqual(vigenciaDesdeLegal('BENEFICIO VÁLIDO PARA PAGOS LOS DÍAS LUNES Y MARTES DEL 01 DE SEPTIEMBRE AL 29 DE DICIEMBRE 2026'), { desde: '2026-09-01', hasta: '2026-12-29' });
  assert.deepEqual(vigenciaDesdeLegal('PROMOCIÓN VÁLIDA HASTA EL 31 DE DICIEMBRE DE 2026, PARA LOS PAGOS'), { desde: null, hasta: '2026-12-31' });
  assert.equal(vigenciaDesdeLegal('Para más información, consultá acá'), null);
});

test('provincia: convierte el detalle de Día (NFC, sin tope, lunes)', () => {
  const p = convertir(DIA, { slug: 'dia' });
  assert.equal(p.id, 'provincia:1076');
  assert.equal(p.entidad, 'provincia');
  assert.equal(p.fuente, 'provincia');
  assert.equal(p.comercio, 'Día');
  assert.equal(p.rubro, 'supermercados');
  assert.equal(p.descuentoPct, 20);
  assert.equal(p.cuotas, null);
  assert.equal(p.tope, null);
  assert.deepEqual(p.dias, [1]);
  assert.equal(p.desde, '2026-10-01');
  assert.equal(p.hasta, '2026-12-31');
  assert.deepEqual(p.medios, ['cuenta-dni', 'nfc', 'credito']);
  assert.match(p.condiciones, /^¡Activá NFC ahora! ¿No tenés NFC\?/);
  assert.equal(p.url, 'https://www.bancoprovincia.com.ar/cuentadni/contenidos/cdniBeneficios/#dia');
});

test('provincia: tope semanal, fin de semana y exclusiones que no cuentan como medio', () => {
  const p = convertir(GASTRO_1317);
  assert.equal(p.rubro, 'gastronomia');
  assert.equal(p.descuentoPct, 35);
  assert.deepEqual(p.tope, { monto: 10000, frecuencia: 'Semanal' });
  assert.deepEqual(p.dias, [6, 7]);
  assert.equal(p.desde, '2026-12-01');
  assert.equal(p.hasta, '2026-12-31');
  assert.deepEqual(p.medios, ['cuenta-dni', 'qr']);
});

test('provincia: tipo 2 = cuotas sin interés, todos los días', () => {
  const p = convertir(CUOTAS);
  assert.equal(p.descuentoPct, null);
  assert.equal(p.cuotas, 3);
  assert.deepEqual(p.dias, []);
  assert.equal(p.desde, '2026-12-01');
  assert.ok(p.medios.includes('credito'));
  assert.notEqual(p.rubro, 'gastronomia'); // "Tarjeteá" no es "tea"
});

test('provincia: urlPagina propia del beneficio', () => {
  const p = convertir({ ...DIA, Beneficio: { ...DIA.Beneficio, urlPagina: '/web/CDNI_especial_localidades' } });
  assert.equal(p.url, 'https://www.bancoprovincia.com.ar/web/CDNI_especial_localidades');
});
