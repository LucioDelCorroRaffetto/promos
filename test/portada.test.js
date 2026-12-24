import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { candidatasPortada } from '../src/portada-datos.js';
import { portada } from '../src/portada.js';
import { marcaDe, tapaDe, rubroDeOferta } from '../public/marcas.js';

const P = (id, comercio, entidad, extra = {}) => ({ id, comercio, entidad, rubro: 'supermercados', titulo: '', descuentoPct: 20, cuotas: null, tope: null, dias: [], desde: null, hasta: '2026-12-31', medios: [], ...extra });
const promos = [
  P('a', 'Coto', 'galicia'), P('b', 'COTO', 'bbva', { descuentoPct: 30 }), P('c', 'Almacén Pepe', 'galicia', { descuentoPct: 25 }), P('d', 'Jumbo', 'bbva'),
  P('e', 'Vea', 'macro', { dias: [5] }), P('f', 'Disco', 'macro', { hasta: '2026-12-20' }), P('g', 'Kiosco', 'macro'), P('h', 'Dietética', 'macro'),
];
const base = candidatasPortada(promos, { hoy: '2026-12-24' });

test('portada: solo lo que sirve ese día, sin repetir comercio y con las marcas adelante', () => {
  const r = portada(base, { fecha: '2026-12-24' }); // jueves
  const todas = [...r.mejores, ...r.filas.flatMap((f) => f.items), ...r.mas];
  assert.ok(!todas.some((x) => x.id === 'e' || x.id === 'f'), 'ni la del viernes ni la vencida');
  assert.equal(r.mejores.filter((x) => /coto/i.test(x.comercio)).length, 1);
  assert.equal(r.mejores[0].id, 'b');
  assert.equal(new Set(todas.map((x) => x.id)).size, todas.length, 'ninguna se repite entre filas');
  assert.ok(portada(base, { fecha: '2026-12-25' }).mejores.concat(portada(base, { fecha: '2026-12-25' }).mas).length >= 1);
});

test('portada: con mis bancos, las ajenas van solo al final', () => {
  const r = portada(base, { fecha: '2026-12-24', bancos: ['galicia'] });
  assert.ok(r.mejores.every((x) => x.loTengo === true));
  assert.ok(r.mas.some((x) => x.loTengo === false));
});

test('tapas: marcas conocidas y rubro para el resto', () => {
  assert.equal(marcaDe("Mc Donald's").texto, "McDonald's");
  assert.equal(marcaDe('Diario La Capital'), null); // "Día" es exacto
  assert.equal(tapaDe('www.lajuana.com.ar', 'gastronomia').texto, 'lajuana');
  assert.match(tapaDe('La Juana', 'gastronomia').fondo, /^hsl\(\d+ \d+% \d+%\)$/);
  assert.equal(rubroDeOferta({ titulo: 'Samsung Galaxy A37 5G 256gb' }), 'electro');
});

test('la página no usa emojis como íconos', async () => {
  for (const f of ['app.js', 'index.html', 'marcas.js', 'estilos.css']) {
    assert.doesNotMatch(await readFile(new URL('../public/' + f, import.meta.url), 'utf8'), /\p{Emoji_Presentation}|\ufe0f(?!')/u, f);
  }
});
