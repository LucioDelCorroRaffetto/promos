import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entidadDesdeTexto, mediosDesdeTexto, topeDesdeTexto, fechasDesdeTexto, NUEVAS_ENTIDADES } from '../src/fuentes/entidades-texto.js';
import { ENTIDADES } from '../src/modelo.js';

test('entidades-texto: nombres y logos', () => {
  assert.equal(entidadDesdeTexto('logo_naranjax2.png'), 'naranjax');
  assert.equal(entidadDesdeTexto('logo_macro_bma3.png'), 'macro');
  assert.equal(entidadDesdeTexto('Banco_Nacion'), 'nacion');
  assert.equal(entidadDesdeTexto('BNA'), 'nacion');
  assert.equal(entidadDesdeTexto('Santander_Rio'), 'santander');
  assert.equal(entidadDesdeTexto('Frances'), 'bbva');
  assert.equal(entidadDesdeTexto('Superville'), 'supervielle');
  assert.equal(entidadDesdeTexto('Cuenta DNI'), 'provincia');
  assert.equal(entidadDesdeTexto('Banco Provincia de Córdoba'), 'bancor');
  assert.equal(entidadDesdeTexto('Ciudadania Porteña'), 'tarjetaba');
  assert.equal(entidadDesdeTexto('Banco Ciudad'), 'ciudad');
  assert.equal(entidadDesdeTexto('Mercado Pago'), 'mercadopago');
  assert.equal(entidadDesdeTexto('MP  15%'), 'mercadopago');
  assert.equal(entidadDesdeTexto('Master Card'), 'mastercard');
  assert.equal(entidadDesdeTexto('Club La Nación'), 'clublanacion');
  assert.equal(entidadDesdeTexto('Cuenta-Digital.webp'), 'carrefour');
  assert.equal(entidadDesdeTexto('Nacionales'), null);
  assert.equal(entidadDesdeTexto('', null, 'Galicia'), 'galicia');
});

test('entidades-texto: todo id es de ENTIDADES o de NUEVAS_ENTIDADES', () => {
  const ids = new Set([...ENTIDADES, ...NUEVAS_ENTIDADES].map((e) => e.id));
  for (const t of ['logo_columbia_1', 'Sidecreer', 'American Express', 'Cabal', 'Anses', 'Banco del Sol', 'Banco Entre Rios', 'Banco Corrientes', 'Modo', 'Ualá', 'Prex', 'Personal Pay', 'ICBC', 'Credicoop', 'Comafi', 'Patagonia', 'Hipotecario', 'comunidad', 'Visa', 'Binance']) {
    const id = entidadDesdeTexto(t);
    assert.ok(id && ids.has(id), `${t} -> ${id}`);
  }
  // Las nuevas no repiten ids existentes.
  for (const e of NUEVAS_ENTIDADES) assert.ok(!ENTIDADES.some((x) => x.id === e.id), e.id);
});

test('entidades-texto: medios, tope y fechas', () => {
  assert.deepEqual(mediosDesdeTexto('En un pago con tarjetas de crédito Visa y Mastercard'), ['credito', 'visa', 'mastercard']);
  assert.deepEqual(mediosDesdeTexto('escaneando el QR de MODO'), ['qr-modo']);
  assert.ok(mediosDesdeTexto('Tarjetas prepagas Visa').includes('prepaga'));
  assert.ok(!mediosDesdeTexto('por débito automático').includes('debito'));
  assert.deepEqual(topeDesdeTexto('Tope de Reintegro de $20.000 por transacción.'), { monto: 20000, frecuencia: 'Por compra' });
  assert.deepEqual(topeDesdeTexto('tope de reintegro $ 9.500 por semana'), { monto: 9500, frecuencia: 'Semanal' });
  assert.deepEqual(topeDesdeTexto('TOPE $20.000 POR BANCO, POR MES'), { monto: 20000, frecuencia: 'Mensual' });
  assert.equal(topeDesdeTexto('Sin tope de reintegro.'), null);
  assert.deepEqual(fechasDesdeTexto('DEL 01/12/2026 AL 31/12/26'), ['2026-12-01', '2026-12-31']);
});
