import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leer, mapearCategoria, rubroDeCategoria, CATEGORIAS } from '../src/fuentes/bbva.js';
import { RUBROS } from '../src/modelo.js';

const BASE = 'https://go.bbva.com.ar/willgo/fgo/API/v3';
const promo = (id, cabecera) => ({ id, cabecera, subcabecera: '', esCampaniaMadre: false, fechaDesde: '2026-12-01', fechaHasta: '2026-12-31', diasPromo: '1,1,1,1,1,1,1', montoTope: '', grupoTarjeta: 'Tarjetas de crédito BBVA' });
const pagina = (data, total, paginas) => ({ code: 0, message: `Comunicaciones: ${total}   paginas: ${paginas}`, data });

const RUBROS_BBVA = [
  { idRubro: 3, nombre: 'Gastronomía', orden: 2 },
  { idRubro: 26, nombre: 'Otros comercios y servicios', orden: 13 },
  { idRubro: 170, nombre: 'Moda', orden: 4 },
  { idRubro: 999, nombre: 'Mascotas y veterinarias', orden: 14 },
];

// Respuestas fijas por URL; anota el orden de los pedidos.
function servidorFalso(rutas) {
  const pedidos = [];
  const pedir = async (url) => {
    pedidos.push(url.replace(BASE, ''));
    const r = rutas[url.replace(BASE, '')];
    if (!r) throw new Error(`sin respuesta para ${url}`);
    return r;
  };
  return { pedir, pedidos };
}

const RUTAS = {
  '/rubros/filtro?filtro_padre=true': { rubros: RUBROS_BBVA },
  '/communications?pager=0&rubros=3': pagina([promo('1', 'Bruto 20%'), promo('2', 'Café Martínez 15%')], 3, 2),
  '/communications?pager=1&rubros=3': pagina([promo('3', 'La Parolaccia 25%')], 3, 2),
  '/communications?pager=0&rubros=170': pagina([promo('4', 'Kosiuko 30%'), promo('2', 'Café Martínez 15%')], 2, 1),
  '/communications?pager=0&rubros=999': pagina([promo('7', 'Puppis 10%')], 1, 1),
  // Genérica: Coto -> supermercados por nombre; Zzz -> respaldo 'servicios'; Bruto ya estaba en Gastronomía.
  '/communications?pager=0&rubros=26': pagina([promo('5', 'Coto 10%'), promo('6', 'Zzz Lavadero 10%'), promo('1', 'Bruto 20%')], 3, 1),
  '/communications?pager=0': pagina([promo('1', 'Bruto 20%')], 7, 1),
};

test('bbva rubros: el mapeo apunta a ids válidos de RUBROS', () => {
  const ids = new Set(RUBROS.map((r) => r.id));
  for (const [id, c] of Object.entries(CATEGORIAS)) assert.ok(ids.has(c.rubro), `categoría ${id} -> ${c.rubro}`);
  assert.deepEqual(mapearCategoria({ idRubro: 3, nombre: 'Gastronomía' }), { rubro: 'gastronomia', generica: false });
  assert.deepEqual(mapearCategoria({ idRubro: 999, nombre: 'Mascotas y veterinarias' }), { rubro: 'mascotas', generica: false });
  assert.deepEqual(mapearCategoria({ idRubro: 998, nombre: 'Cosas raras' }), { rubro: 'otros', generica: true });
  assert.equal(rubroDeCategoria({ idRubro: 26 }, 'Farmacity'), 'farmacia');
  assert.equal(rubroDeCategoria({ idRubro: 26 }, 'Zzz'), 'servicios');
  assert.equal(rubroDeCategoria({ idRubro: 3 }, 'Zzz'), 'gastronomia');
});

test('bbva rubros: recorre por categoría, no duplica y respeta la pausa', async () => {
  const { pedir, pedidos } = servidorFalso(RUTAS);
  let pausas = 0;
  const { promos, completa } = await leer({ pedir, pausa: async () => { pausas++; } });
  assert.equal(completa, true);
  assert.equal(pausas, pedidos.length - 1, 'una pausa entre cada par de pedidos');
  // Genéricas al final, y el control del total al cierre.
  assert.equal(pedidos[0], '/rubros/filtro?filtro_padre=true');
  assert.equal(pedidos.at(-2), '/communications?pager=0&rubros=26');
  assert.equal(pedidos.at(-1), '/communications?pager=0');
  assert.equal(pedidos.length, 7);

  const ids = promos.map((p) => p.id).sort();
  assert.deepEqual(ids, ['bbva:1', 'bbva:2', 'bbva:3', 'bbva:4', 'bbva:5', 'bbva:6', 'bbva:7']);
  const rubro = Object.fromEntries(promos.map((p) => [p.comercio, p.rubro]));
  assert.deepEqual(rubro, {
    Bruto: 'gastronomia', // también en "Otros", pero gana la específica
    'Café Martínez': 'gastronomia', // también en Moda: gana la primera específica
    'La Parolaccia': 'gastronomia',
    Kosiuko: 'indumentaria',
    Puppis: 'mascotas',
    Coto: 'supermercados',
    'Zzz Lavadero': 'servicios',
  });
});

test('bbva rubros: si faltan promos respecto del total, no es completa', async () => {
  const { pedir } = servidorFalso({ ...RUTAS, '/communications?pager=0': pagina([promo('8', 'Sin Categoria 5%')], 9, 1) });
  const anteriores = new Map([['bbva:8', { id: 'bbva:8', rubro: 'hogar' }]]);
  const { promos, completa } = await leer({ pedir, pausa: async () => {}, anteriores });
  assert.equal(completa, false);
  assert.equal(promos.find((p) => p.id === 'bbva:8').rubro, 'hogar'); // conserva el rubro conocido
});

test('bbva rubros: maxPaginas corta la corrida y la marca incompleta', async () => {
  const { pedir, pedidos } = servidorFalso(RUTAS);
  const { promos, completa } = await leer({ pedir, pausa: async () => {}, maxPaginas: 2 });
  assert.equal(completa, false);
  assert.equal(pedidos.length, 3); // categorías + 2 páginas
  assert.equal(promos.length, 3);
});

test('bbva rubros: si no hay categorías, usa el listado general', async () => {
  const { pedir } = servidorFalso({
    '/rubros/filtro?filtro_padre=true': { rubros: [] },
    '/communications?pager=0': pagina([promo('1', 'Coto 10%')], 1, 1),
  });
  const { promos, completa } = await leer({ pedir, pausa: async () => {} });
  assert.equal(completa, true);
  assert.equal(promos[0].rubro, 'supermercados');
});
