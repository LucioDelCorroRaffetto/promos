// Interfaz: busca contra /api/promos y guarda "mis bancos" en localStorage.
const $ = (id) => document.getElementById(id);
const CLAVE = 'promos.misBancos';
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

const misBancos = new Set(JSON.parse(localStorage.getItem(CLAVE) ?? '[]'));
let entidades = [];

const pesos = (n) => `$${Number(n).toLocaleString('es-AR')}`;
const fechaCorta = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') : '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function hoyLocal() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

async function iniciar() {
  $('fecha').value = hoyLocal();
  const cat = await fetch('/api/catalogos').then((r) => r.json());
  entidades = cat.entidades;

  for (const r of cat.rubros) $('rubro').insertAdjacentHTML('beforeend', `<option value="${r.id}">${esc(r.nombre)}</option>`);

  $('misBancos').innerHTML = entidades.map((e) => `
    <label class="chip"><input type="checkbox" value="${e.id}" ${misBancos.has(e.id) ? 'checked' : ''}>
      ${esc(e.nombre)} ${e.fuente ? '' : '<small>(pronto)</small>'}</label>`).join('');
  $('misBancos').addEventListener('change', (ev) => {
    const v = ev.target.value;
    ev.target.checked ? misBancos.add(v) : misBancos.delete(v);
    localStorage.setItem(CLAVE, JSON.stringify([...misBancos]));
    pintarResumenBancos();
    buscar();
  });
  if (!misBancos.size) $('misBancosPanel').open = true;
  pintarResumenBancos();

  const fuentes = Object.entries(cat.fuentes ?? {});
  const nombre = (id) => esc(entidades.find((e) => e.id === id)?.nombre ?? id);
  const dias = (iso) => (iso ? (Date.now() - Date.parse(iso)) / 86_400_000 : Infinity);
  const problema = (f) => {
    const sinActualizar = dias(f.ultimaLecturaOk ?? (f.ok ? f.ultimaLectura : null));
    if (sinActualizar > 2) return `hace ${Number.isFinite(sinActualizar) ? Math.floor(sinActualizar) : 'muchos'} días que no se actualiza`;
    if (f.sospechosa) return 'la última lectura trajo muchas menos promos que antes (no se borró nada)';
    if (!f.ok) return 'falló la última lectura';
    return null;
  };
  const avisos = fuentes.filter(([, f]) => problema(f));
  $('avisos').innerHTML = avisos.map(([id, f]) => `<p class="aviso">⚠ ${nombre(id)}: ${esc(problema(f))}. Las promos de ese banco pueden estar desactualizadas.</p>`).join('');
  $('fuentes').innerHTML = fuentes.length
    ? `Datos de las páginas oficiales de cada banco. Siempre confirmá en la fuente antes de pagar.<ul>${fuentes.map(([id, f]) =>
      `<li>${nombre(id)}: ${f.cantidad} promos, leído el ${new Date(f.ultimaLectura).toLocaleString('es-AR', { hour12: false })}${problema(f) ? ` — <b>${esc(problema(f))}</b>` : ''}</li>`).join('')}</ul>`
    : 'Todavía no hay datos: corré <code>npm run actualizar</code>.';

  let t;
  $('q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(buscar, 180); });
  for (const id of ['fecha', 'rubro', 'soloHoy', 'soloMios']) $(id).addEventListener('change', buscar);

  const q = new URLSearchParams(location.search).get('q');
  if (q) $('q').value = q;
  buscar();
}

function pintarResumenBancos() {
  const nombres = entidades.filter((e) => misBancos.has(e.id)).map((e) => e.nombre);
  $('misBancosResumen').textContent = nombres.length ? `— ${nombres.join(', ')}` : '— ninguno marcado';
}

let pedido = 0;
async function buscar() {
  const n = ++pedido;
  const p = new URLSearchParams({
    q: $('q').value.trim(),
    fecha: $('fecha').value,
    bancos: [...misBancos].join(','),
    limite: '150',
  });
  if ($('rubro').value) p.set('rubro', $('rubro').value);
  if ($('soloHoy').checked) p.set('hoy', '1');
  if ($('soloMios').checked) p.set('mios', '1');
  const r = await fetch(`/api/promos?${p}`).then((x) => x.json());
  if (n !== pedido) return; // llegó una respuesta vieja
  const hoyN = r.resultados.filter((x) => x.estado.hoy && x.loTengo !== false).length;
  $('estado').textContent = r.total
    ? `${r.total} promo${r.total > 1 ? 's' : ''} · el ${r.dia} ${fechaCorta(r.fecha)} te sirven ${hoyN}${r.total > r.resultados.length ? ` · mostrando ${r.resultados.length}` : ''}`
    : 'No hay promos que coincidan.';
  $('resultados').innerHTML = r.resultados.map(tarjeta).join('');
}

function tarjeta(x) {
  const beneficio = [x.descuentoPct ? `${x.descuentoPct}%` : null, x.cuotas ? `${x.cuotas} cuotas` : null].filter(Boolean).join(' + ') || '—';
  const dias = x.dias?.length ? x.dias.map((d) => DIAS[d - 1]).join(', ') : 'todos los días';
  const tope = x.tope?.monto ? `Tope ${pesos(x.tope.monto)}${x.tope.frecuencia ? ` (${esc(x.tope.frecuencia.toLowerCase())})` : ''}` : null;
  const vigencia = `${x.desde ? `del ${fechaCorta(x.desde)} ` : ''}hasta el ${fechaCorta(x.hasta)}`;
  const tengo = x.loTengo === null ? '' : x.loTengo
    ? `<span class="badge si">Lo tenés</span>`
    : `<span class="badge off">No tenés ${esc(x.entidadNombre)}</span>`;
  const cuando = x.estado.hoy ? `<span class="badge si">Hoy sí</span>` : `<span class="badge no">${esc(x.estado.cuando)}</span>`;
  const apagada = !x.estado.hoy || x.loTengo === false;
  return `<li class="promo ${apagada ? 'apagada' : ''}">
    <div class="fila"><h3>${esc(x.comercio)}</h3><span class="beneficio">${esc(beneficio)}</span></div>
    <p class="detalle">${esc(x.entidadNombre)} · ${esc(x.rubroNombre)} · ${esc(dias)} · ${esc(vigencia)}${tope ? ` · ${esc(tope)}` : ''}</p>
    ${x.condiciones ? `<p class="detalle">${esc(x.condiciones.slice(0, 220))}</p>` : ''}
    <div class="badges">${cuando}${tengo}${(x.medios ?? []).map((m) => `<span class="badge neutro">${esc(m)}</span>`).join('')}</div>
    <a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Ver en la página del banco</a>
  </li>`;
}

iniciar();

// App instalable: el service worker solo funciona en localhost o https.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
