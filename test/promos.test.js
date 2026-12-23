import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, diaSemana, diasDesdeTexto, fechaDMY } from '../src/texto.js';
import { leerDias, convertir as convertirBBVA } from '../src/fuentes/bbva.js';
import { convertirListado, aplicarDetalle } from '../src/fuentes/galicia.js';
import { limpiarComercio } from '../src/fuentes/comun.js';
import { sincronizar } from '../src/sincronizar.js';
import { buscar, estado, resumen } from '../src/consulta.js';
import { huella, inferirRubro } from '../src/modelo.js';

const promo = (extra = {}) => {
  const p = {
    id: 'x:1', entidad: 'galicia', fuente: 'x', comercio: "McDonald's", rubro: 'gastronomia', titulo: '20% de ahorro',
    descuentoPct: 20, cuotas: null, tope: { monto: 5000, frecuencia: 'Mensual' }, dias: [3], desde: '2026-12-01', hasta: '2026-12-31',
    medios: ['credito'], condiciones: '', url: '', ...extra,
  };
  return { ...p, huella: huella(p) };
};

test('texto: normaliza, días y fechas', () => {
  assert.equal(normalizar("McDonald's Café"), 'mcdonald s cafe');
  assert.equal(diaSemana('2026-12-23'), 3); // miércoles
  assert.equal(diaSemana('2026-12-27'), 7); // domingo
  assert.deepEqual(diasDesdeTexto('Todos los días'), []);
  assert.deepEqual(diasDesdeTexto('Miércoles'), [3]);
  assert.deepEqual(diasDesdeTexto('Lunes a Miércoles'), [1, 2, 3]);
  assert.equal(fechaDMY('01/10/2026'), '2026-10-01');
});

test('bbva: días con lunes primero y título -> comercio/%/cuotas', () => {
  assert.deepEqual(leerDias('0,1,0,0,0,0,0'), [2]);
  assert.deepEqual(leerDias('1,1,1,1,1,1,1'), []);
  assert.deepEqual(leerDias(null), []);
  assert.equal(limpiarComercio('Supermercados Vea QR Modo 20%'), 'Supermercados Vea');
  const p = convertirBBVA({ id: '1', cabecera: 'Bowen 20% y 6 cuotas', subcabecera: '. .Promoción válida desde 01-12-2026 hasta 29-12-2026', fechaDesde: '2026-12-01', fechaHasta: '2026-12-29', diasPromo: '0,1,0,0,0,0,0', montoTope: '50000', grupoTarjeta: 'Tarjetas de crédito BBVA' });
  assert.equal(p.comercio, 'Bowen');
  assert.equal(p.descuentoPct, 20);
  assert.equal(p.cuotas, 6);
  assert.deepEqual(p.dias, [2]);
  assert.equal(p.tope.monto, 50000);
  assert.deepEqual(p.medios, ['credito']);
});

test('galicia: listado + detalle', () => {
  const l = convertirListado({ id: 9, titulo: 'Bar Los Troncos', subtitulo: 'Gastronomía', promocion: '25% de ahorro', leyendaDiasAplicacion: 'Miércoles', fechaHasta: '2026-12-31T00:00:00', mediosDePago: ['TarjetaVisa.png'] });
  assert.equal(l.rubro, 'gastronomia');
  assert.deepEqual(l.dias, [3]);
  assert.equal(l.descuentoPct, 25);
  const d = aplicarDetalle(l, {
    financiero: { porcentajeAhorro: 25, topeReintegro: 8000, tipoTope: 'Mensual', cuotasSinInteres: { desde: 0, hasta: 0 } },
    vigencia: { fechaDesde: '01/12/2026', fechaHasta: '31/12/2026', diasAplicacion: ['Mi'] },
    tarjetas: { credito: ['Visa.png'], debito: [] }, leyendas: { paga: 'Con tus <b>Tarjetas Galicia</b>.' }, mediosDePago: {},
  });
  assert.equal(d.tope.monto, 8000);
  assert.equal(d.desde, '2026-12-01');
  assert.ok(d.medios.includes('credito'));
  assert.ok(!d.condiciones.includes('<b>'));
  assert.equal(d.meta.detalle, true);
});

test('rubro: la categoría del banco pesa más que el nombre', () => {
  assert.equal(inferirRubro('Entretenimiento', 'Sin Bandera - Movistar Arena'), 'entretenimiento');
  assert.equal(inferirRubro('', 'Farmacity'), 'farmacia');
});

test('sincronizar: agrega, corrige, borra y vence', () => {
  const hoy = '2026-12-23';
  const ahora = '2026-12-23T10:00:00Z';
  const actuales = [
    promo({ id: 'x:1' }),
    promo({ id: 'x:2', comercio: 'Coto' }),
    promo({ id: 'x:3', comercio: 'Viejo', hasta: '2026-12-01' }),
    promo({ id: 'y:1', fuente: 'y', comercio: 'Otra fuente' }),
  ];
  const leidas = [
    { ...promo({ id: 'x:1' }), descuentoPct: 25 }, // cambió
    promo({ id: 'x:4', comercio: 'Nueva' }),
  ];
  const { promos, cambios } = sincronizar(actuales, 'x', leidas, { hoy, ahora, completa: true });
  assert.deepEqual(cambios.nuevas, ['x:4']);
  assert.deepEqual(cambios.corregidas, [{ id: 'x:1', campos: ['descuentoPct'] }]);
  assert.deepEqual(cambios.borradas, ['x:2']);
  assert.deepEqual(cambios.vencidas, ['x:3']);
  assert.deepEqual(promos.map((p) => p.id).sort(), ['x:1', 'x:4', 'y:1']);

  // Si la fuente falla, se conserva lo que había (menos lo vencido)
  const fallo = sincronizar(actuales, 'x', null, { hoy, ahora });
  assert.deepEqual(fallo.promos.map((p) => p.id).sort(), ['x:1', 'x:2', 'y:1']);

  // Lectura parcial: no borra las que no vio
  const parcial = sincronizar(actuales, 'x', [promo({ id: 'x:1' })], { hoy, ahora, completa: false });
  assert.ok(parcial.promos.some((p) => p.id === 'x:2'));
});

test('buscar: "macdonalds" encuentra McDonald\'s y marca hoy / otro día / lo tengo', () => {
  const promos = [promo(), promo({ id: 'x:2', entidad: 'bbva', dias: [5] }), promo({ id: 'x:3', comercio: 'Coto', rubro: 'supermercados' })];
  const r = buscar(promos, { q: 'macdonalds', fecha: '2026-12-23', bancos: ['galicia'] });
  assert.equal(r.total, 2);
  assert.equal(r.resultados[0].id, 'x:1');
  assert.equal(r.resultados[0].estado.hoy, true);
  assert.equal(r.resultados[0].loTengo, true);
  assert.equal(r.resultados[1].estado.hoy, false);
  assert.match(r.resultados[1].estado.cuando, /viernes/);
  assert.equal(r.resultados[1].loTengo, false);
  assert.equal(buscar(promos, { q: 'super', fecha: '2026-12-23' }).total, 1); // por rubro
  assert.match(resumen(promos, { q: 'mcdonalds', fecha: '2026-12-23', bancos: ['galicia'] }), /Hoy miércoles tenés 1 promo/);
});

test('estado: todavía no empezó / vencida', () => {
  assert.match(estado(promo({ desde: '2027-01-05' }), '2026-12-23').cuando, /empieza/);
  assert.equal(estado(promo({ hasta: '2026-12-01' }), '2026-12-23').cuando, 'vencida');
});
