import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clasificar, diagnosticar, espiar, resumirPagina } from '../src/diagnostico.js';

test('diagnóstico: distingue rechazo, caída, red, mudanza y cambio de página', () => {
  assert.equal(clasificar('HTTP 403 en https://banco.test/'), 'rechazo');
  assert.equal(clasificar('HTTP 429 en https://banco.test/'), 'rechazo');
  assert.equal(clasificar('HTTP 503 en https://banco.test/'), 'caida');
  assert.equal(clasificar('HTTP 404 en https://banco.test/'), 'mudanza');
  assert.equal(clasificar('fetch failed'), 'red');
  assert.equal(clasificar('The operation was aborted due to timeout'), 'red');
  assert.equal(clasificar('Patagonia: no encontré categorías en el menú (¿cambió la página?)'), 'cambio');
});
test('diagnóstico: un 404 porque el servicio está apagado es una caída, no una mudanza', () => {
  const d = (pagina) => diagnosticar('HTTP 404 en https://banco.test/', { status: 404, cabeceras: {}, pagina }).tipo;
  assert.equal(d('SRVE0255E: A WebGroup/Virtual Host to handle /api has not been defined.'), 'caida');
  assert.equal(d('Página no encontrada'), 'mudanza');
});
test('diagnóstico: el resumen saca código y direcciones IP', () => {
  assert.equal(resumirPagina('<style>a{}</style><h1>Bloqueado</h1><script>x</script> IP 10.20.30.40'), 'Bloqueado IP [ip]');
});
test('diagnóstico: recuerda la respuesta de error sin pedir de nuevo ni gastar el cuerpo', async () => {
  let pedidos = 0;
  const e = espiar(async () => { pedidos++; return new Response('<h1>Forbidden</h1>', { status: 403, headers: { server: 'awselb/2.0' } }); });
  const res = await e.fetch('https://banco.test/');
  assert.equal(await res.text(), '<h1>Forbidden</h1>');
  assert.equal(pedidos, 1);
  const d = diagnosticar('HTTP 403 en https://banco.test/', e.ultima());
  assert.equal(d.tipo, 'rechazo');
  assert.match(d.texto, /server=awselb\/2\.0.*"Forbidden"/);
  assert.equal(diagnosticar('fetch failed', e.ultima()).texto, 'no se pudo llegar a la página'); // otra falla: no mezcla
  e.olvidar(); assert.equal(e.ultima(), null);
});
