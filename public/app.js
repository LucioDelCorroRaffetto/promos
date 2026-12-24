// Interfaz: busca contra /api/promos y guarda "mis bancos" en localStorage.
import { crearCuenta } from './cuenta.js';

const $ = (id) => document.getElementById(id);
const CLAVE = 'promos.misBancos';
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const TANDA = 40;

const ICONOS = {
  supermercados: '🛒', gastronomia: '🍔', combustible: '⛽', farmacia: '💊', indumentaria: '👕', hogar: '🛋️',
  viajes: '✈️', transporte: '🚌', servicios: '🧾', entretenimiento: '🎬', educacion: '📚', mascotas: '🐾',
  belleza: '💄', shopping: '🎁', otros: '🏷️',
};
const COLORES = {
  galicia: '#e8710a', bbva: '#004481', santander: '#ec0000', nacion: '#0f6fb7', provincia: '#00804a', macro: '#1f4fa3',
  icbc: '#c4161c', supervielle: '#d71920', ciudad: '#0d5fa6', credicoop: '#0a7a3e', patagonia: '#00629b', hipotecario: '#f28c00',
  comafi: '#00538a', mercadopago: '#00a6e3', modo: '#5b2bd6', uala: '#3c5bf0', naranjax: '#fe5000', personalpay: '#00b3a4',
  prex: '#7a29e0', binance: '#c99400', visa: '#1a1f71', mastercard: '#eb001b', amex: '#2e77bc', cabal: '#005b9a',
  carrefour: '#1e4fa0', coto: '#e30613', clublanacion: '#0a3d62', anses: '#0072bb', todos: '#64748b',
};
const TIPOS = { banco: 'Bancos', billetera: 'Billeteras virtuales', tarjeta: 'Tarjetas', otras: 'Clubes, comercios y programas' };
const grupoDe = (e) => (['banco', 'billetera', 'tarjeta'].includes(e.tipo) ? e.tipo : 'otras');

// Lo guardado en el dispositivo se valida al leer: si está roto o tocado, se ignora.
function leerGuardado(clave) { try { return JSON.parse(localStorage.getItem(clave)); } catch { return null; } }
function guardar(clave, valor) { try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* modo privado */ } }
const enteros = (v, max) => (Array.isArray(v) ? [...new Set(v.filter((n) => Number.isInteger(n) && n >= 1 && n <= max))] : []);
const CLAVE_DIAS = 'promos.misDias';
const validarPerfil = (d) => ({
  bancos: Array.isArray(d?.bancos) ? [...new Set(d.bancos.filter((x) => typeof x === 'string' && /^[a-z0-9]{2,30}$/.test(x)))].slice(0, 80) : [],
  compras: enteros(d?.compras, 7),
  cobro: enteros(d?.cobro, 31).slice(0, 2),
});
const inicial = validarPerfil({ ...leerGuardado(CLAVE_DIAS), bancos: leerGuardado(CLAVE) });
const misBancos = new Set(inicial.bancos);
const misDias = { compras: inicial.compras, cobro: inicial.cobro };

// Cuenta opcional: sincroniza el perfil entre dispositivos.
const cuenta = crearCuenta({
  leer: () => ({ bancos: [...misBancos], compras: misDias.compras, cobro: misDias.cobro }),
  validar: validarPerfil,
  aplicar(p) {
    misBancos.clear();
    for (const b of p.bancos) misBancos.add(b);
    misDias.compras = p.compras; misDias.cobro = p.cobro;
    guardar(CLAVE, p.bancos); guardar(CLAVE_DIAS, misDias);
    pintarPerfil();
    if (!$('dialogoBancos').open) nuevaBusqueda();
  },
  avisar: pintarCuenta,
});
let entidades = [];
let rubrosLista = [];
let rubroElegido = '';
let limite = TANDA;

// Dos modos: con servidor (npm start, /api/...) o estático (GitHub Pages: datos/*.json y búsqueda acá).
let estatico = null; // { promos, buscar } cuando no hay servidor
async function catalogos() {
  try {
    const r = await fetch('api/catalogos');
    if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) return r.json();
  } catch { /* sin servidor */ }
  const [cat, datos, mod] = await Promise.all([
    fetch('datos/catalogos.json').then((r) => r.json()),
    fetch('datos/promos.json').then((r) => r.json()),
    import('./js/consulta.js'),
  ]);
  estatico = { promos: datos.promos, buscar: mod.buscar };
  return cat;
}

const pesos = (n) => `$${Number(n).toLocaleString('es-AR')}`;
const fechaCorta = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') : '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Los links vienen de afuera (bancos, Telegram): solo http(s), nunca "javascript:" u otros.
const urlSegura = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? esc(x.href) : ''; } catch { return ''; } };
const iniciales = (n) => n.replace(/^Banco\s+/i, '').split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();

function fechaLocal(desfaseDias = 0) {
  const d = new Date(Date.now() + desfaseDias * 86_400_000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

async function iniciar() {
  $('fecha').value = fechaLocal();
  $('estado').textContent = 'Cargando promos…';
  $('resultados').innerHTML = ESQUELETO;
  const cat = await catalogos();
  entidades = cat.entidades;
  rubrosLista = cat.rubros;

  pintarRubros();
  pintarDialogoBancos();
  pintarBotonBancos();
  pintarFormDias();
  pintarFuentes(cat);

  // Búsqueda
  let t;
  $('q').addEventListener('input', () => { $('limpiar').hidden = !$('q').value; clearTimeout(t); t = setTimeout(nuevaBusqueda, 200); });
  $('limpiar').addEventListener('click', () => { $('q').value = ''; $('limpiar').hidden = true; $('q').focus(); nuevaBusqueda(); });

  // Día
  elegirDia = (boton) => {
    for (const b of document.querySelectorAll('.segmento button')) b.classList.toggle('activo', b === boton);
    $('fecha').parentElement.classList.toggle('activo', !boton);
    pintarMisDias();
    nuevaBusqueda();
  };
  $('diaHoy').addEventListener('click', () => { $('fecha').value = fechaLocal(); elegirDia($('diaHoy')); });
  $('diaManana').addEventListener('click', () => { $('fecha').value = fechaLocal(1); elegirDia($('diaManana')); });
  $('fecha').addEventListener('change', () => {
    const v = $('fecha').value;
    elegirDia(v === fechaLocal() ? $('diaHoy') : v === fechaLocal(1) ? $('diaManana') : null);
  });
  for (const id of ['soloHoy', 'soloMios']) $(id).addEventListener('change', nuevaBusqueda);

  pintarMisDias();

  // Mi perfil
  const abrir = () => { $('dialogoBancos').showModal(); cuenta.preparar(); };
  pintarCuenta({ nombre: null });
  $('cuentaEntrar').addEventListener('click', cuenta.entrar);
  $('cuentaSalir').addEventListener('click', cuenta.salir);
  $('cuentaBorrar').addEventListener('click', () => { if (confirm('¿Borrar tu cuenta y el perfil guardado en ella? No se puede deshacer. En este dispositivo tus datos quedan.')) cuenta.borrar(); });
  cuenta.retomar();
  $('abrirBancos').addEventListener('click', abrir);
  $('bienvenidaBoton').addEventListener('click', abrir);
  $('dialogoBancos').addEventListener('close', () => nuevaBusqueda());
  $('dialogoBancos').addEventListener('click', (ev) => { if (ev.target === $('dialogoBancos')) $('dialogoBancos').close(); });

  $('verMas').addEventListener('click', () => { limite += TANDA; buscar(); });

  const q = new URLSearchParams(location.search).get('q');
  if (q) { $('q').value = q; $('limpiar').hidden = false; }
  if (location.hash === '#ofertas') cambiarVista('ofertas'); else nuevaBusqueda();
}

// ---------- Mis días: próximas compras y cobro ----------
let elegirDia = () => {};
const sumarDias = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diaSemana = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay() || 7;

/** Próxima fecha en que cae el día `n` del mes (si el mes es más corto, el último día). */
function proximoCobro(n, hoy) {
  const [a, m] = hoy.split('-').map(Number);
  for (const mes of [m - 1, m]) {
    const ultimo = new Date(Date.UTC(a, mes + 1, 0)).getUTCDate();
    const f = new Date(Date.UTC(a, mes, Math.min(n, ultimo))).toISOString().slice(0, 10);
    if (f >= hoy) return f;
  }
  return null;
}

function pintarMisDias() {
  const hoy = fechaLocal();
  const chips = [];
  for (let i = 0; i < 7; i++) { const f = sumarDias(hoy, i); if (misDias.compras.includes(diaSemana(f))) chips.push([f, '🛒 Compras']); }
  for (const n of misDias.cobro) chips.push([proximoCobro(n, hoy), '💵 Cobro']);
  chips.sort((x, y) => x[0].localeCompare(y[0]));
  $('misDias').hidden = !chips.length;
  $('misDias').innerHTML = chips.map(([f, t]) => {
    const cuando = f === hoy ? 'hoy' : f === fechaLocal(1) ? 'mañana' : `${DIAS_CORTOS[diaSemana(f) - 1].toLowerCase()} ${fechaCorta(f)}`;
    return `<button type="button" data-fecha="${f}" class="${$('fecha').value === f ? 'activo' : ''}">${t} ${cuando}</button>`;
  }).join('');
}

function pintarPerfil() { pintarDialogoBancos(); pintarBotonBancos(); pintarFormDias(); pintarMisDias(); }

function pintarCuenta({ nombre, mensaje = '' }) {
  $('cuentaTexto').textContent = nombre
    ? `Entraste como ${nombre}. Tu perfil se sincroniza entre tus dispositivos.`
    : 'Tu perfil se guarda en este dispositivo. Si entrás con Google, lo tenés también en los otros: guardamos tu nombre, mail y foto de Google, tus bancos y tus días.';
  $('cuentaMensaje').textContent = mensaje;
  $('cuentaEntrar').hidden = Boolean(nombre);
  $('cuentaSalir').hidden = $('cuentaBorrar').hidden = !nombre;
}

function pintarFormDias() {
  $('diasCompra').innerHTML = DIAS_CORTOS.map((d, i) => `<label><input type="checkbox" value="${i + 1}" aria-label="${DIAS[i]}" ${misDias.compras.includes(i + 1) ? 'checked' : ''}>${d}</label>`).join('');
  for (const [i, id] of ['cobro1', 'cobro2'].entries()) {
    $(id).innerHTML = '<option value="">—</option>' + Array.from({ length: 31 }, (_, n) => `<option ${misDias.cobro[i] === n + 1 ? 'selected' : ''}>${n + 1}</option>`).join('');
    $(id).onchange = guardarDias;
  }
  $('diasCompra').onchange = guardarDias;
  $('misDias').onclick = (ev) => {
    const f = ev.target.closest('button')?.dataset.fecha;
    if (!f) return;
    $('fecha').value = f;
    elegirDia(f === fechaLocal() ? $('diaHoy') : f === fechaLocal(1) ? $('diaManana') : null);
  };
  $('borrarPerfil').onclick = () => {
    if (!confirm(cuenta.conSesion() ? '¿Borrar tus bancos y tus días, acá y en tu cuenta?' : '¿Borrar tus bancos y tus días?')) return;
    misBancos.clear(); misDias.compras = []; misDias.cobro = [];
    try { localStorage.removeItem(CLAVE); localStorage.removeItem(CLAVE_DIAS); } catch { /* nada guardado */ }
    $('soloMios').checked = false;
    pintarPerfil();
    cuenta.cambio();
  };
}

function guardarDias() {
  misDias.compras = [...$('diasCompra').querySelectorAll('input:checked')].map((x) => Number(x.value));
  misDias.cobro = enteros([Number($('cobro1').value), Number($('cobro2').value)], 31);
  guardar(CLAVE_DIAS, misDias);
  cuenta.cambio();
  pintarMisDias();
}

// ---------- Animaciones ----------
const ESQUELETO = '<li class="promo esqueleto" aria-hidden="true"><div class="beneficio"></div><div class="cuerpo"><i></i><i></i><i></i></div></li>'.repeat(4);

/** Entrada en cascada, solo de las tarjetas que no estaban antes en la lista. */
const vistas = new WeakMap();
function animarLista(ul) {
  const antes = vistas.get(ul) ?? new Set();
  const ahora = new Set();
  let i = 0;
  for (const li of ul.querySelectorAll('.promo[data-id]')) {
    ahora.add(li.dataset.id);
    if (!antes.has(li.dataset.id) && i < 10) { li.style.setProperty('--i', i++); li.classList.add('entra'); }
  }
  vistas.set(ul, ahora);
}

function pintarRubros() {
  const boton = (id, nombre, icono) =>
    `<button type="button" class="rubro ${id === rubroElegido ? 'activo' : ''}" data-rubro="${id}" aria-pressed="${id === rubroElegido}">
      <span aria-hidden="true">${icono}</span>${esc(nombre)}</button>`;
  $('rubros').innerHTML = boton('', 'Todo', '✨') + rubrosLista.map((r) => boton(r.id, r.nombre.split(' y ')[0], ICONOS[r.id] ?? '🏷️')).join('');
  $('rubros').onclick = (ev) => {
    const b = ev.target.closest('.rubro');
    if (!b) return;
    rubroElegido = b.dataset.rubro;
    pintarRubros();
    nuevaBusqueda();
  };
}

function pintarDialogoBancos() {
  const grupos = Object.entries(TIPOS).map(([tipo, titulo]) => {
    const lista = entidades.filter((e) => e.id !== 'todos' && grupoDe(e) === tipo);
    if (!lista.length) return '';
    return `<fieldset class="grupo"><legend>${titulo}</legend><div class="chips">${lista.map((e) => `
      <label class="chip-banco"><input type="checkbox" value="${e.id}" ${misBancos.has(e.id) ? 'checked' : ''}>
        <span class="logo" style="--c:${COLORES[e.id] ?? '#64748b'}">${esc(iniciales(e.nombre))}</span>
        <span class="nombre">${esc(e.nombre)}${e.fuente ? '' : '<small>sin datos todavía</small>'}</span>
        <span class="tilde" aria-hidden="true">✓</span></label>`).join('')}</div></fieldset>`;
  });
  $('misBancos').innerHTML = grupos.join('');
  $('misBancos').onchange = (ev) => {
    const v = ev.target.value;
    ev.target.checked ? misBancos.add(v) : misBancos.delete(v);
    guardar(CLAVE, [...misBancos]);
    cuenta.cambio();
    pintarBotonBancos();
  };
}

function pintarBotonBancos() {
  const n = misBancos.size;
  $('bancosBoton').textContent = n ? `Mi perfil (${n})` : 'Mi perfil';
  $('bienvenida').hidden = n > 0;
  $('soloMios').disabled = !n;
  $('soloMios').closest('label').classList.toggle('deshabilitado', !n);
}

function pintarFuentes(cat) {
  const fuentes = Object.entries(cat.fuentes ?? {});
  const nombre = (id) => esc(entidades.find((e) => e.id === id)?.nombre ?? id);
  const dias = (iso) => (iso ? (Date.now() - Date.parse(iso)) / 86_400_000 : Infinity);
  const problema = (f) => {
    const sinActualizar = dias(f.ultimaLecturaOk ?? (f.ok ? f.ultimaLectura : null));
    if (sinActualizar > 2) return `hace ${Number.isFinite(sinActualizar) ? Math.floor(sinActualizar) : 'muchos'} días que no se actualiza`;
    if (f.sospechosa) return 'la última lectura trajo muchas menos promos que antes';
    if (!f.ok) return 'falló la última lectura';
    return null;
  };
  const avisos = fuentes.filter(([, f]) => problema(f));
  $('avisos').innerHTML = avisos.map(([id, f]) => `<p class="aviso" role="status">⚠️ <b>${nombre(id)}</b>: ${esc(problema(f))}. Sus promos pueden estar desactualizadas.</p>`).join('');
  $('fuentes').innerHTML = fuentes.length
    ? `<p>${Number(cat.total ?? 0).toLocaleString('es-AR')} promos de ${fuentes.length} fuentes.</p><ul>${fuentes.map(([id, f]) =>
      `<li><span>${nombre(id)}</span><span>${Number(f.cantidad).toLocaleString('es-AR')} · ${new Date(f.ultimaLectura).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}${problema(f) ? ` · <b>${esc(problema(f))}</b>` : ''}</span></li>`).join('')}</ul>`
    : '<p>Todavía no hay datos: corré <code>npm run actualizar</code>.</p>';
}

function nuevaBusqueda() { if (typeof vista !== 'undefined' && vista === 'ofertas') return; limite = TANDA; buscar(); }

let pedido = 0;
async function buscar() {
  const n = ++pedido;
  const p = new URLSearchParams({ q: $('q').value.trim(), fecha: $('fecha').value, bancos: [...misBancos].join(','), limite: String(limite) });
  if (rubroElegido) p.set('rubro', rubroElegido);
  if ($('soloHoy').checked) p.set('hoy', '1');
  if ($('soloMios').checked && misBancos.size) p.set('mios', '1');
  $('resultados').setAttribute('aria-busy', 'true');
  let r;
  try {
    r = estatico
      ? estatico.buscar(estatico.promos, { q: p.get('q'), fecha: p.get('fecha'), bancos: [...misBancos], rubro: rubroElegido || undefined, soloHoy: p.has('hoy'), soloMios: p.has('mios'), limite })
      : await fetch(`api/promos?${p}`).then((x) => x.json());
  }
  catch { if (n === pedido) $('estado').textContent = 'No se pudo conectar. Probá de nuevo en un rato.'; return; }
  if (n !== pedido) return; // llegó una respuesta vieja
  $('resultados').removeAttribute('aria-busy');

  const fecha = r.fecha;
  const esHoy = fecha === fechaLocal();
  const cuando = esHoy ? `Hoy ${r.dia}` : fecha === fechaLocal(1) ? `Mañana ${r.dia}` : `El ${r.dia} ${fechaCorta(fecha)}`;
  $('hoyTexto').textContent = `${cuando[0].toUpperCase()}${cuando.slice(1)} ${esHoy ? fechaCorta(fecha) : ''}`.trim();

  const sirven = r.hoyTuyas ?? r.resultados.filter((x) => x.estado.hoy && x.loTengo !== false).length;
  const q = $('q').value.trim();
  if (!r.total) {
    $('estado').innerHTML = '';
    $('resultados').innerHTML = `<li class="vacio"><span aria-hidden="true">🔎</span><p><b>No encontramos promos${q ? ` para “${esc(q)}”` : ''}.</b></p><p>Probá con otro nombre, otro rubro o sacá algún filtro.</p></li>`;
    $('verMas').hidden = true;
    return;
  }
  const quien = misBancos.size ? 'te sirven' : 'sirven';
  $('estado').innerHTML = `<span class="numero">${sirven.toLocaleString('es-AR')}</span> ${quien} ${cuando.toLowerCase()} <span class="de">de ${r.total.toLocaleString('es-AR')} promos${q ? ` para “${esc(q)}”` : ''}</span>`;

  // Agrupamos: primero las que sirven, después el resto.
  const buenas = r.resultados.filter((x) => x.estado.hoy && x.loTengo !== false);
  const otras = r.resultados.filter((x) => !(x.estado.hoy && x.loTengo !== false));
  $('resultados').innerHTML =
    (buenas.length ? buenas.map(tarjeta).join('') : '') +
    (otras.length ? `<li class="separador">${buenas.length ? 'Otros días o bancos que no tenés' : `Ninguna te sirve ${cuando.toLowerCase()}; estas son para otros días o bancos`}</li>${otras.map(tarjeta).join('')}` : '');
  animarLista($('resultados'));
  $('verMas').hidden = r.total <= r.resultados.length;
}

function tarjeta(x) {
  const pct = x.descuentoPct ? `${x.descuentoPct}%` : null;
  const cuotas = x.cuotas ? `${x.cuotas}` : null;
  const valor = pct
    ? `<span class="valor">${pct}</span><span class="unidad">${x.cuotas ? `+ ${x.cuotas} cuotas` : 'de descuento'}</span>`
    : cuotas
      ? `<span class="valor">${cuotas}</span><span class="unidad">cuotas sin interés</span>`
      : `<span class="valor chico">Promo</span>`;
  const dias = x.dias?.length ? (x.dias.length === 5 && !x.dias.includes(6) && !x.dias.includes(7) ? 'Lun a Vie' : x.dias.map((d) => DIAS_CORTOS[d - 1]).join(' · ')) : 'Todos los días';
  const tope = x.tope?.monto ? `Tope ${pesos(x.tope.monto)}${x.tope.frecuencia ? ` ${esc(x.tope.frecuencia.toLowerCase())}` : ''}` : 'Sin tope informado';
  const vigencia = x.hasta ? `${x.desde ? `Del ${fechaCorta(x.desde)} al` : 'Hasta el'} ${fechaCorta(x.hasta)}` : 'Sin fecha de fin';
  const sirve = x.estado.hoy && x.loTengo !== false;
  const estado = x.loTengo === false
    ? `<span class="estado-promo no-tenes">No tenés ${esc(x.entidadNombre)}</span>`
    : x.estado.hoy
      ? `<span class="estado-promo si">✓ ${x.loTengo === true && misBancos.size ? 'Te sirve' : $('fecha').value === fechaLocal() ? 'Vale hoy' : 'Vale ese día'}</span>`
      : `<span class="estado-promo otro-dia">${esc(x.estado.cuando.replace(/^otro día: /, 'Solo '))}</span>`;
  const color = COLORES[x.entidad] ?? '#64748b';
  return `<li class="promo ${sirve ? '' : 'apagada'}" data-id="${esc(x.id)}">
    <div class="beneficio" style="--c:${color}">${valor}</div>
    <div class="cuerpo">
      <div class="arriba">
        <h3>${esc(x.comercio)}</h3>
        ${estado}
      </div>
      <p class="entidad"><span class="punto" style="--c:${color}"></span>${esc(x.entidadNombre)}</p>
      <ul class="datos">
        <li>${ICONOS[x.rubro] ?? '🏷️'} ${esc(x.rubroNombre)}</li>
        <li>📅 ${esc(dias)}</li>
        <li>💰 ${esc(tope)}</li>
      </ul>
      <details class="mas">
        <summary>Ver detalle</summary>
        <p class="titulo-promo">${esc(x.titulo)}</p>
        <p>⏳ ${esc(vigencia)}</p>
        ${x.medios?.length ? `<p>Pagando con: ${x.medios.map((m) => `<span class="medio">${esc(m.replace(/-/g, ' '))}</span>`).join(' ')}</p>` : ''}
        ${x.condiciones ? `<p class="condiciones">${esc(x.condiciones.slice(0, 400))}${x.condiciones.length > 400 ? '…' : ''}</p>` : ''}
        ${urlSegura(x.url) ? `<a class="boton-secundario" href="${urlSegura(x.url)}" target="_blank" rel="noopener noreferrer">Ver en la página oficial ↗</a>` : ''}
      </details>
    </div>
  </li>`;
}

// ---------- Pestaña Ofertas (Telegram) ----------
const FILTROS_OFERTAS = [
  ['', '✨ Todo'], ['meli', '🛒 Mercado Libre'], ['cupon', '🎟️ Con cupón'], ['unpeso', '🪙 A $1'], ['viajes', '✈️ Viajes'],
];
let ofertas = null;
let filtroOferta = '';
let limiteOfertas = TANDA;
let vista = 'bancos';

function cambiarVista(v) {
  vista = v;
  $('vistaBancos').hidden = v !== 'bancos';
  $('vistaOfertas').hidden = v !== 'ofertas';
  for (const [id, nombre] of [['tabBancos', 'bancos'], ['tabOfertas', 'ofertas']]) {
    $(id).classList.toggle('activo', v === nombre);
    $(id).setAttribute('aria-selected', String(v === nombre));
  }
  $('q').placeholder = v === 'ofertas' ? 'Buscá una oferta: zapatillas, notebook, Brasil…' : '¿Dónde vas a comprar? Ej: Coto, McDonald\'s, YPF';
  $('abrirBancos').hidden = v === 'ofertas';
  if (v === 'ofertas') cargarOfertas(); else nuevaBusqueda();
}

async function cargarOfertas() {
  if (!ofertas) {
    $('estadoOfertas').textContent = 'Cargando ofertas…';
    $('listaOfertas').innerHTML = ESQUELETO;
    try {
      const r = await fetch(estatico ? 'datos/ofertas.json' : 'api/ofertas');
      ofertas = r.ok ? (await r.json()).ofertas ?? [] : [];
    } catch { ofertas = []; }
    // Un filtro sin ninguna oferta no se muestra.
    for (const b of $('filtrosOfertas').children) b.hidden = b.dataset.filtro !== '' && !ofertas.some((o) => pasaFiltro(o, b.dataset.filtro));
  }
  pintarOfertas();
}

function pasaFiltro(o, f) {
  if (f === 'meli') return o.tienda === 'Mercado Libre';
  if (f === 'cupon') return Boolean(o.conCupon ?? o.cupon);
  if (f === 'unpeso') return Boolean(o.unPeso);
  if (f === 'viajes') return o.tema === 'viajes' || o.tienda === 'Viajes';
  return true;
}

function pintarOfertas() {
  const q = $('q').value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const lista = ofertas.filter((o) => {
    if (!pasaFiltro(o, filtroOferta)) return false;
    return !q || `${o.titulo} ${o.texto}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q);
  });
  $('estadoOfertas').innerHTML = lista.length
    ? `<span class="numero">${lista.length.toLocaleString('es-AR')}</span> ofertas`
    : '';
  $('listaOfertas').innerHTML = lista.length
    ? lista.slice(0, limiteOfertas).map(tarjetaOferta).join('')
    : '<li class="vacio"><span aria-hidden="true">🔎</span><p><b>No hay ofertas que coincidan.</b></p><p>Probá con otra palabra o sacá el filtro.</p></li>';
  animarLista($('listaOfertas'));
  $('verMasOfertas').hidden = lista.length <= limiteOfertas;
}

function hace(iso) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 60) return `hace ${Math.max(min, 1)} min`;
  if (min < 1440) return `hace ${Math.round(min / 60)} h`;
  const d = Math.round(min / 1440);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

function tarjetaOferta(o) {
  const precio = o.precio !== null && o.precio !== undefined
    ? `<span class="valor">${o.moneda === 'USD' ? 'U$D ' : '$'}${Number(o.precio).toLocaleString('es-AR')}</span><span class="unidad">${o.unPeso ? '¡a $1!' : 'precio'}</span>`
    : '<span class="valor chico">Oferta</span>';
  const color = o.tienda === 'Mercado Libre' ? '#3483fa' : o.tema === 'viajes' || o.tienda === 'Viajes' ? '#0ea5e9' : '#f97316';
  const resto = o.texto.replace(o.titulo, '').trim();
  return `<li class="promo oferta" data-id="${esc(o.id)}">
    <div class="beneficio" style="--c:${color}">${precio}</div>
    <div class="cuerpo">
      <div class="arriba"><h3>${esc(o.titulo)}</h3>${o.cupon ? `<span class="estado-promo cupon">🎟️ ${esc(o.cupon)}</span>` : ''}</div>
      <p class="entidad">${o.tienda ? `${esc(o.tienda)} · ` : ''}<span class="rubro-mini">${esc(o.canalNombre)} · ${hace(o.fecha)}</span></p>
      ${resto ? `<details class="mas"><summary>Ver detalle</summary><p class="condiciones">${esc(resto.slice(0, 500))}</p></details>` : ''}
      <div class="acciones">
        <a class="boton-principal chico" href="${urlSegura(o.url) || urlSegura(o.post)}" target="_blank" rel="noopener noreferrer">Ir a la oferta ↗</a>
        <a class="boton-secundario chico" href="${urlSegura(o.post)}" target="_blank" rel="noopener noreferrer">Ver en Telegram</a>
      </div>
    </div>
  </li>`;
}

$('filtrosOfertas').innerHTML = FILTROS_OFERTAS.map(([id, n]) => `<button type="button" class="rubro ${id === '' ? 'activo' : ''}" data-filtro="${id}">${n}</button>`).join('');
$('filtrosOfertas').onclick = (ev) => {
  const b = ev.target.closest('.rubro');
  if (!b) return;
  filtroOferta = b.dataset.filtro;
  for (const x of $('filtrosOfertas').children) x.classList.toggle('activo', x === b);
  limiteOfertas = TANDA;
  pintarOfertas();
};
$('verMasOfertas').addEventListener('click', () => { limiteOfertas += TANDA; pintarOfertas(); });
$('tabBancos').addEventListener('click', () => cambiarVista('bancos'));
$('tabOfertas').addEventListener('click', () => cambiarVista('ofertas'));
$('q').addEventListener('input', () => { if (vista === 'ofertas' && ofertas) { limiteOfertas = TANDA; pintarOfertas(); } });

iniciar();

// App instalable: el service worker solo funciona en localhost o https.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
