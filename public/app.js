// Interfaz: busca contra /api/promos y guarda "mis bancos" en localStorage.
import { crearCuenta } from './cuenta.js';
import { crearAvisos, idsDeAviso } from './avisos.js';
import { icono, tapaDe, marcaDe, rubroDeOferta } from './marcas.js';
import { destinoDe } from './destinos.js';
import { crearChat } from './chat.js';
import { pedirUbicacion } from './ubicacion.js';
import { crearComercio } from './comercio.js';
import { claveComercio } from './nombres.js';
import { crearVista } from './compras-vista.js';
import { avisoTope, editar, hoyAR, leerCondiciones, responder, topeRestante } from './topes.js';
import { crearInstalar } from './instalar.js';
import { crearSemana } from './semana-vista.js';
import { crearTarjetas, hayDetalle, soloDeBancos, validarTarjetas } from './tarjetas.js';
import { idEstable, leerMontoGasto, nuevaCompra, recomendar, resumen, validarCompras } from './historial.js';

const $ = (id) => document.getElementById(id);
const CLAVE = 'promos.misBancos';
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const TANDA = 24;
const AUTOMATICAS = 6; // tandas que se cargan solas al bajar; después aparece "Ver más" (y se llega al pie)

const NOMBRE_CORTO = { supermercados: 'Súper', gastronomia: 'Comida', combustible: 'Nafta', indumentaria: 'Ropa', entretenimiento: 'Salidas', transporte: 'Transporte' };
const TITULO_FILA = {
  supermercados: 'Para la compra del súper', gastronomia: 'Salir a comer o pedir', indumentaria: 'Ropa y zapatillas', combustible: 'Cargar nafta', farmacia: 'Farmacia y perfumería',
  hogar: 'Casa y tecnología', viajes: 'Viajes', transporte: 'Moverte por la ciudad', entretenimiento: 'Cine y salidas', belleza: 'Belleza y cuidado', mascotas: 'Para tu mascota', educacion: 'Libros y juguetes', shopping: 'Regalos y shoppings',
};
const COLORES = {
  galicia: '#c75a00', bbva: '#004481', santander: '#ec0000', nacion: '#0f6fb7', provincia: '#00804a', macro: '#1f4fa3',
  icbc: '#c4161c', supervielle: '#d71920', ciudad: '#0d5fa6', credicoop: '#0a7a3e', patagonia: '#00629b', hipotecario: '#b56200',
  comafi: '#00538a', mercadopago: '#0077b6', modo: '#5b2bd6', uala: '#3c5bf0', naranjax: '#d64400', personalpay: '#007a70',
  prex: '#7a29e0', binance: '#8a6500', visa: '#1a1f71', mastercard: '#eb001b', amex: '#2e77bc', cabal: '#005b9a',
  sidecreer: '#0b7285', brubank: '#6c2bd9', carrefour: '#1e4fa0', coto: '#e30613', clublanacion: '#0a3d62', clarin365: '#c8102e', clublavoz: '#1d4e89', clublagaceta: '#7a1f2b', clubeldia: '#2f6b3a', anses: '#0072bb', todos: '#64748b',
};
const TIPOS = { banco: 'Bancos', billetera: 'Billeteras virtuales', tarjeta: 'Tarjetas', otras: 'Clubes, comercios y programas' };
const grupoDe = (e) => (['banco', 'billetera', 'tarjeta'].includes(e.tipo) ? e.tipo : 'otras');

// Lo guardado en el dispositivo se valida al leer: si está roto o tocado, se ignora.
function leerGuardado(clave) { try { return JSON.parse(localStorage.getItem(clave)); } catch { return null; } }
function guardar(clave, valor) { try { localStorage.setItem(clave, JSON.stringify(valor)); return true; } catch { return false; /* modo privado o sin espacio */ } }
const enteros = (v, max) => (Array.isArray(v) ? [...new Set(v.filter((n) => Number.isInteger(n) && n >= 1 && n <= max))] : []);
const CLAVE_DIAS = 'promos.misDias';
const validarPerfil = (d) => ({
  bancos: Array.isArray(d?.bancos) ? [...new Set(d.bancos.filter((x) => typeof x === 'string' && /^[a-z0-9]{2,30}$/.test(x)))].slice(0, 80) : [],
  compras: enteros(d?.compras, 7),
  cobro: enteros(d?.cobro, 31).slice(0, 2),
});
// Zona y gustos: solo en este dispositivo, nunca en la cuenta. La zona es un barrio, no una dirección.
const CLAVE_ZONA = 'promos.miZona';
const CLAVE_GUSTOS = 'promos.misGustos';
function validarZona(z) {
  const nombre = typeof z?.nombre === 'string' ? z.nombre.trim().slice(0, 60) : '';
  const { lat, lon } = z ?? {};
  if (!nombre || !Number.isFinite(lat) || !Number.isFinite(lon) || lat < -55.2 || lat > -21.7 || lon < -73.6 || lon > -53.6) return null;
  return { nombre, lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 };
}
let miZona = validarZona(leerGuardado(CLAVE_ZONA));
let misGustos = (Array.isArray(leerGuardado(CLAVE_GUSTOS)) ? leerGuardado(CLAVE_GUSTOS) : []).filter((x) => typeof x === 'string' && /^[a-z]{2,30}$/.test(x)).slice(0, 20);
const inicial = validarPerfil({ ...leerGuardado(CLAVE_DIAS), bancos: leerGuardado(CLAVE) });
const misBancos = new Set(inicial.bancos);
const misDias = { compras: inicial.compras, cobro: inicial.cobro };
// Qué tarjetas tenés de cada banco: opcional y solo en este dispositivo, nunca en la cuenta.
const CLAVE_TARJETAS = 'promos.misTarjetas';
let misTarjetas = soloDeBancos(validarTarjetas(leerGuardado(CLAVE_TARJETAS)), misBancos);
function guardarTarjetas(t) {
  misTarjetas = t;
  if (hayDetalle(t)) { if (!guardar(CLAVE_TARJETAS, t)) avisar('Tu navegador no deja guardar: se pierde al cerrar'); }
  else try { localStorage.removeItem(CLAVE_TARJETAS); } catch { /* nada guardado */ }
}
const formTarjetas = crearTarjetas({ caja: $('misTarjetas'), esc, cambio: guardarTarjetas });

// Avisos al celular: opcionales y apagados. Aparecen en "Cuenta" solo si la web publicada los tiene configurados.
const avisos = crearAvisos({
  caja: $('avisosCelu'), esc: (s) => esc(s), icono,
  conexion: () => cuenta.conexion(),
  tieneBancos: () => misBancos.size > 0,
  rubros: () => rubrosLista.filter((r) => r.id !== 'otros').map((r) => ({ id: r.id, nombre: NOMBRE_CORTO[r.id] ?? r.nombre })),
  buscarComercio: (q) => enFondo('buscar', { q, limite: 1 }).then((r) => r.resultados[0]?.comercio ?? ''),
});
crearInstalar({ caja: $('instalar'), enlace: $('instalarEnlace'), icono, avisar });
// Cuenta opcional: sincroniza el perfil entre dispositivos.
const cuenta = crearCuenta({
  leer: () => ({ bancos: [...misBancos], compras: misDias.compras, cobro: misDias.cobro }),
  validar: validarPerfil,
  aplicar(p) {
    misBancos.clear();
    for (const b of p.bancos) misBancos.add(b);
    misDias.compras = p.compras; misDias.cobro = p.cobro;
    guardar(CLAVE, p.bancos); guardar(CLAVE_DIAS, misDias);
    guardarTarjetas(soloDeBancos(misTarjetas, misBancos));
    pintarPerfil();
    if (!$('dialogoBancos').open && !avisoAbierto) refrescar();
  },
  avisar: pintarCuenta,
  avisos,
});
let entidades = [];
let rubrosLista = [];
let rubroElegido = '';

// Dos modos: con servidor (npm start, /api/...) o estático (GitHub Pages: datos/*.json y búsqueda acá).
const ESTATICO = 'estatico' in document.documentElement.dataset; // lo marca scripts/construir-web.js
let estatico = null; // { portada, armar } cuando no hay servidor

// La lista completa (~2 MB) se baja y se busca en segundo plano (js/buscador.js), así la página no se traba.
let trabajador; // undefined: sin arrancar; null: este navegador no puede
let ultimoEnvio = 0;
const enEspera = new Map();
let todas = null; // solo para navegadores viejos, sin segundo plano
const cargarTodo = () => (todas ??= fetch('datos/promos.json').then((r) => r.json()).then((d) => d.promos).catch((e) => { todas = null; throw e; }));
let asistenteLento = null;
async function sinTrabajador(tarea, dato) {
  if (tarea === 'soltar') { todas = null; asistenteLento = null; return null; }
  if (tarea === 'preparar') return null;
  const promos = await cargarTodo();
  if (tarea === 'preguntar') {
    const json = (ruta) => fetch(ruta).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
    asistenteLento ??= (await import('./js/asistente.js')).crearAsistente(promos, await json('datos/zonas.json').catch(() => []));
    return asistenteLento.responder(dato.texto, dato.ctx, { ...dato.op, traerLocales: (a) => json(`datos/locales/${encodeURIComponent(a)}.json`) });
  }
  if (tarea === 'porIds') return (await import('./js/consulta.js')).porIds(promos, dato);
  if (tarea === 'letraChica') return promos.find((p) => p.id === dato)?.condiciones ?? null;
  if (tarea === 'cerca') return (await import('./js/zonas.js')).promosCerca(promos, await fetch('datos/cercanos.json').then((r) => r.json()), dato);
  const c = await import('./js/comercio.js');
  if (tarea === 'comercio') return c.paginaComercio(promos, dato);
  return { ...(await import('./js/consulta.js')).buscar(promos, dato), comercios: c.comerciosQueCoinciden(promos, dato) };
}
function enFondo(tarea, dato) {
  if (trabajador === undefined) {
    try {
      trabajador = new Worker('js/buscador.js', { type: 'module' });
      trabajador.onmessage = ({ data }) => { const e = enEspera.get(data.n); enEspera.delete(data.n); if (data.error) e?.falla(new Error('buscador')); else e?.listo(data.r); };
      trabajador.onerror = () => { trabajador = null; for (const e of enEspera.values()) sinTrabajador(e.tarea, e.dato).then(e.listo, e.falla); enEspera.clear(); };
    } catch { trabajador = null; }
  }
  if (!trabajador) return sinTrabajador(tarea, dato);
  return new Promise((listo, falla) => { const n = ++ultimoEnvio; enEspera.set(n, { listo, falla, tarea, dato }); trabajador.postMessage({ n, tarea, dato }); });
}

async function catalogos() {
  if (!ESTATICO) return fetch('api/catalogos').then((r) => r.json());
  const [cat, datos, port, sem] = await Promise.all([
    fetch('datos/catalogos.json').then((r) => r.json()),
    fetch('datos/portada.json').then((r) => r.json()),
    import('./js/portada.js'),
    import('./js/semana.js'),
  ]);
  estatico = { portada: datos.promos, armar: port.portada, semana: sem.semana };
  return cat;
}

const pesos = (n) => `$${Number(n).toLocaleString('es-AR')}`;
const fechaCorta = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') : '');
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
// Los links vienen de afuera (bancos, Telegram): solo http(s), nunca "javascript:" u otros.
const urlSegura = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? esc(x.href) : ''; } catch { return ''; } };

function fechaLocal(desfaseDias = 0) {
  const d = new Date(Date.now() + desfaseDias * 86_400_000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

async function iniciar() {
  $('fecha').value = fechaLocal();
  $('portada').innerHTML = `<div class="fila"><h2>Cargando promos…</h2><ul class="carril">${ESQUELETO}</ul></div>`;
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
  $('limpiar').addEventListener('click', () => { $('q').value = ''; $('limpiar').hidden = true; $('q').focus(); if (vista === 'ofertas') pintarOfertas(); else nuevaBusqueda(); });

  // Día
  elegirDia = (boton) => {
    for (const b of [$('diaHoy'), $('diaManana')]) b.classList.toggle('activo', b === boton);
    $('otroDia').classList.toggle('activo', !boton);
    $('otroDiaTexto').textContent = boton ? 'Otro día' : `${DIAS_CORTOS[diaSemana($('fecha').value) - 1]} ${fechaCorta($('fecha').value)}`;
    pintarMisDias();
    refrescar();
  };
  $('fecha').min = fechaLocal();
  $('otroDia').addEventListener('click', () => { try { $('fecha').showPicker(); } catch { $('fecha').focus(); } });
  $('diaHoy').addEventListener('click', () => { $('fecha').value = fechaLocal(); elegirDia($('diaHoy')); });
  $('diaManana').addEventListener('click', () => { $('fecha').value = fechaLocal(1); elegirDia($('diaManana')); });
  $('fecha').addEventListener('change', () => {
    const v = $('fecha').value;
    if (!v) { $('fecha').value = fechaLocal(); return elegirDia($('diaHoy')); }
    elegirDia(v === fechaLocal() ? $('diaHoy') : v === fechaLocal(1) ? $('diaManana') : null);
  });
  for (const id of ['soloHoy', 'soloMios']) $(id).addEventListener('change', nuevaBusqueda);

  pintarMisDias();

  // Mi perfil
  const abrir = () => {
    $('buscarBanco').value = ''; pintarDialogoBancos(); pintarFormDias(); abrirSolapa('Bancos');
    $('dialogoBancos').showModal();
  };
  prepararPerfil();
  $('solapaZona').hidden = !estatico; // usa los archivos de la web publicada
  $('solapaZona').parentElement.classList.toggle('solapas-cuatro', Boolean(estatico));
  if (estatico) $('abrirAsistente').hidden = false;
  $('dialogoBancos').addEventListener('close', () => chat.cambiaronBancos([...misBancos].map((b) => entidades.find((e) => e.id === b)?.nombre).filter(Boolean)));
  abrirPerfil = abrir;
  pintarCuenta({ nombre: null });
  $('irInicio').addEventListener('click', (ev) => { ev.preventDefault(); textos.bancos = ''; $('q').value = ''; $('limpiar').hidden = true; rubroElegido = ''; pintarRubros(); cambiarVista('bancos', true); scrollTo(0, 0); });
  $('cuentaEntrar').addEventListener('click', cuenta.entrar);
  $('cuentaSalir').addEventListener('click', cuenta.salir);
  $('cuentaBorrar').addEventListener('click', () => { if (confirm('¿Borrar tu cuenta y el perfil guardado en ella? No se puede deshacer. En este dispositivo tus datos quedan.')) cuenta.borrar(); });
  cuenta.retomar();
  $('abrirBancos').addEventListener('click', abrir);
  $('portada').addEventListener('click', (ev) => { if (ev.target.closest('#bienvenidaBoton')) abrir(); });
  $('dialogoBancos').addEventListener('close', () => { pintarMisDias(); refrescar(); });
  $('dialogoBancos').addEventListener('click', (ev) => { if (ev.target === $('dialogoBancos')) $('dialogoBancos').close(); });

  const q = new URLSearchParams(location.search).get('q');
  if (q) { $('q').value = q; $('limpiar').hidden = false; }
  pintarPregunta();
  // Si mientras cargaba ya tocaste otra sección, te quedás ahí.
  if (comercioDeLaDireccion()) mostrarComercio();
  else cambiarVista(['ofertas', 'guardadas'].includes(location.hash.slice(1)) ? location.hash.slice(1) : vista);
  if (estatico) recibirAvisos();

  // La app instalada queda abierta días: al volver, se pone en la fecha y trae lo nuevo.
  let dia = fechaLocal(); let leido = Date.now();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    if (!reclamando && !$('preguntaReintegro').contains(document.activeElement)) pintarPregunta();
    const viejo = Date.now() - leido > 3 * 3_600_000; const otroDia = dia !== fechaLocal();
    if (!viejo && !otroDia) return;
    const enHoy = $('fecha').value <= dia || $('fecha').value < fechaLocal();
    dia = fechaLocal(); leido = Date.now(); $('fecha').min = dia;
    pedidoOfertas = null; if (estatico) enFondo('soltar').catch(() => {});
    try { pintarFuentes(await catalogos()); } catch { /* sin red: quedan los que estaban */ }
    await traerOfertas();
    if (enHoy) $('fecha').value = dia;
    if ($('detalle').open || $('dialogoBancos').open || $('asistente').open || avisoAbierto) return;
    elegirDia($('fecha').value === dia ? $('diaHoy') : $('fecha').value === fechaLocal(1) ? $('diaManana') : null);
    if (vista === 'ofertas') pintarOfertas();
  });
  // Con "ahorro de datos" prendido, la lista completa se baja recién al buscar.
  if (estatico && !navigator.connection?.saveData) setTimeout(() => enFondo('preparar').catch(() => {}), 800);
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
  for (let i = 0; i < 7; i++) { const f = sumarDias(hoy, i); if (misDias.compras.includes(diaSemana(f))) chips.push([f, 'Compras']); }
  for (const n of misDias.cobro) chips.push([proximoCobro(n, hoy), 'Cobro']);
  chips.sort((x, y) => x[0].localeCompare(y[0]));
  $('misDias').hidden = !chips.length;
  $('misDias').innerHTML = chips.map(([f, t]) => {
    const cuando = f === hoy ? 'hoy' : f === fechaLocal(1) ? 'mañana' : `${DIAS_CORTOS[diaSemana(f) - 1].toLowerCase()} ${fechaCorta(f)}`;
    return `<button type="button" data-fecha="${f}" class="chip ${$('fecha').value === f ? 'activo' : ''}">${icono(t === 'Cobro' ? 'billete' : 'supermercados')}${t} ${cuando}</button>`;
  }).join('');
}

function pintarPerfil() { pintarDialogoBancos(); pintarBotonBancos(); pintarFormDias(); pintarMisDias(); }

function pintarCuenta({ nombre, mensaje = '' }) {
  $('cuentaTitulo').textContent = nombre ? nombre : 'Tu perfil en todos tus dispositivos';
  $('cuentaTexto').textContent = nombre
    ? 'Tu perfil se sincroniza solo entre tus dispositivos.'
    : 'Ahora está guardado solo en este. Entrar es opcional: la app funciona igual sin cuenta.';
  $('cuentaAvatar').innerHTML = nombre ? esc([...nombre][0].toUpperCase()) : icono('perfil');
  $('cuentaAvatar').classList.toggle('con-sesion', Boolean(nombre));
  $('cuentaQue').hidden = Boolean(nombre);
  $('cuentaMensaje').textContent = mensaje;
  $('cuentaEntrar').hidden = Boolean(nombre);
  $('cuentaSalir').hidden = $('cuentaBorrar').hidden = !nombre;
}

// Partes del perfil. Google se carga recién al abrir "Cuenta".
function abrirSolapa(cual) {
  for (const s of ['Bancos', 'Zona', 'Dias', 'Cuenta']) {
    $(`panel${s}`).hidden = s !== cual;
    $(`solapa${s}`).setAttribute('aria-selected', String(s === cual));
    $(`solapa${s}`).tabIndex = s === cual ? 0 : -1;
  }
  document.querySelector('.perfil .dialogo-cuerpo').scrollTop = 0;
  if (cual === 'Cuenta') { cuenta.preparar(); avisos.abrir(); }
  if (cual === 'Zona') { $('buscarZona').value = ''; $('zonaOpciones').innerHTML = ''; pintarZona(); traerLugares().catch(() => {}); }
}
function prepararPerfil() {
  const orden = estatico ? ['Bancos', 'Zona', 'Dias', 'Cuenta'] : ['Bancos', 'Dias', 'Cuenta'];
  prepararZona();
  for (const [i, s] of orden.entries()) {
    $(`solapa${s}`).addEventListener('click', () => abrirSolapa(s));
    $(`solapa${s}`).addEventListener('keydown', (ev) => {
      const paso = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
      if (!paso) return;
      const otra = orden[(i + paso + orden.length) % orden.length]; abrirSolapa(otra); $(`solapa${otra}`).focus();
    });
  }
  $('buscarBanco').addEventListener('input', pintarDialogoBancos);
  $('buscarBanco').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ev.preventDefault(); }); // que no cierre la ventana
  $('elegidos').addEventListener('click', (ev) => { const id = ev.target.closest('button')?.dataset.banco; if (id) { alternarBanco(id, false); pintarDialogoBancos(); } });
  $('otroCobro').addEventListener('click', () => { $('cobroExtra').hidden = false; $('otroCobro').hidden = true; $('cobro2').focus(); });
}

// ---------- Mi zona y mis gustos ----------
let lugares = null;
const traerLugares = () => (lugares ??= Promise.all([fetch('datos/lugares.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), import('./js/zonas.js')])
  .then(([lista, z]) => ({ lista, ...z })).catch((e) => { lugares = null; throw e; }));
const nombreLugar = ([n, prov]) => (prov && prov !== n ? `${n}, ${prov === 'Capital Federal' ? 'CABA' : prov}` : n);
function elegirZona(z) {
  miZona = validarZona(z);
  if (miZona) { if (!guardar(CLAVE_ZONA, miZona)) avisar('Tu navegador no deja guardar: se pierde al cerrar'); }
  else try { localStorage.removeItem(CLAVE_ZONA); } catch { /* nada guardado */ }
  $('buscarZona').value = ''; $('zonaOpciones').innerHTML = '';
  pintarZona(); pintarResumen();
}
function pintarZona() {
  $('zonaElegida').innerHTML = miZona ? `<button type="button" aria-label="Sacar ${esc(miZona.nombre)}">${esc(miZona.nombre)}${icono('cerrar')}</button>` : '';
  $('misGustos').innerHTML = rubrosLista.filter((r) => r.id !== 'otros').map((r) => `<label class="chip opcion"><input type="checkbox" value="${esc(r.id)}" ${misGustos.includes(r.id) ? 'checked' : ''}>${icono(r.id)}${esc(NOMBRE_CORTO[r.id] ?? r.nombre)}</label>`).join('');
}
function prepararZona() {
  let pedidoZona = 0; let opciones = [];
  const decir = (t) => { $('zonaOpciones').innerHTML = `<p class="perfil-ayuda">${esc(t)}</p>`; };
  const buscarZona = async () => {
    const n = ++pedidoZona; const texto = $('buscarZona').value;
    opciones = [];
    if (texto.trim().length < 3) { $('zonaOpciones').innerHTML = ''; return; }
    let l;
    try { l = await traerLugares(); } catch { if (n === pedidoZona) decir('No pude cargar los barrios. Fijate si tenés internet.'); return; }
    if (n !== pedidoZona) return;
    opciones = l.buscarLugares(texto, l.lista);
    if (!opciones.length) return decir(/\b(?:caba|capital(?: federal)?)\b/i.test(texto) ? '¿En qué barrio? Por ejemplo, Almagro.' : /\d/.test(texto) ? 'Agregá el barrio o la localidad después de una coma. Por ejemplo: Rivadavia 1200, Morón.' : 'No conozco ese lugar. Probá con una localidad más grande que te quede cerca.');
    $('zonaOpciones').innerHTML = opciones.map((x, i) => `<button type="button" class="chip" data-zona="${i}">${icono('lugar')}${esc(nombreLugar(x))}</button>`).join('');
  };
  const tomar = (x) => { pedidoZona++; elegirZona({ nombre: nombreLugar(x), lat: x[2], lon: x[3] }); };
  let espera;
  $('buscarZona').addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(buscarZona, 150); });
  $('buscarZona').addEventListener('keydown', async (ev) => { if (ev.key !== 'Enter') return; ev.preventDefault(); clearTimeout(espera); await buscarZona(); if (opciones.length === 1) tomar(opciones[0]); });
  $('zonaOpciones').addEventListener('click', (ev) => { const i = ev.target.closest('[data-zona]')?.dataset.zona; if (i !== undefined && opciones[i]) tomar(opciones[i]); });
  $('zonaElegida').addEventListener('click', (ev) => { if (ev.target.closest('button')) { elegirZona(null); $('buscarZona').focus(); } });
  $('zonaUbicacion').addEventListener('click', async () => {
    const n = ++pedidoZona;
    $('zonaUbicacion').disabled = true; decir('Pidiendo tu ubicación…');
    try {
      const [p, l] = await Promise.all([pedirUbicacion(), traerLugares().catch(() => { throw new Error('No pude cargar los barrios. Fijate si tenés internet.'); })]);
      if (n !== pedidoZona) return;
      const x = l.lugarDe(p, l.lista);
      // Lejos de todo lugar conocido: sirve igual, con el punto aproximado.
      elegirZona({ nombre: x ? `Cerca de ${nombreLugar(x)}` : 'Mi ubicación', ...p });
    } catch (e) { if (n === pedidoZona) decir(e.message); } finally { $('zonaUbicacion').disabled = false; }
  });
  $('misGustos').addEventListener('change', () => { misGustos = [...$('misGustos').querySelectorAll('input:checked')].map((x) => x.value); guardar(CLAVE_GUSTOS, misGustos); });
}
const cercaDe = () => miZona?.nombre.replace(/^Cerca de /, '').replace(/^Mi ubicación$/, 'tu ubicación');

function pintarResumen() {
  const n = misBancos.size;
  const partes = [miZona ? cercaDe() : '', n ? `${n} ${n === 1 ? 'banco o billetera' : 'bancos y billeteras'}` : '', misDias.compras.length ? `compras ${[...misDias.compras].sort().map((d) => DIAS_CORTOS[d - 1].toLowerCase()).join(', ')}` : '', misDias.cobro.length ? `cobro el ${misDias.cobro.join(' y ')}` : ''].filter(Boolean);
  $('perfilResumen').textContent = partes.join(' · ') || 'Elegí tus bancos y te mostramos lo que podés usar.';
  const hoy = fechaLocal();
  const fechas = [];
  for (let i = 0; i < 7; i++) { const f = sumarDias(hoy, i); if (misDias.compras.includes(diaSemana(f))) { fechas.push(`compras ${DIAS[diaSemana(f) - 1]} ${fechaCorta(f)}`); break; } }
  const cobro = misDias.cobro.map((d) => proximoCobro(d, hoy)).sort()[0];
  if (cobro) fechas.push(`cobro ${DIAS[diaSemana(cobro) - 1]} ${fechaCorta(cobro)}`);
  $('proximas').innerHTML = fechas.length ? `${icono('calendario')}<span>Lo próximo: ${fechas.join(' y ')}.</span>` : '';
}

function pintarFormDias() {
  $('cobroExtra').hidden = !misDias.cobro[1]; $('otroCobro').hidden = Boolean(misDias.cobro[1]);
  $('diasCompra').innerHTML = DIAS_CORTOS.map((d, i) => `<label><input type="checkbox" value="${i + 1}" aria-label="${DIAS[i]}" ${misDias.compras.includes(i + 1) ? 'checked' : ''}>${d}</label>`).join('');
  for (const [i, id] of ['cobro1', 'cobro2'].entries()) {
    $(id).innerHTML = '<option value="">Elegir</option>' + Array.from({ length: 31 }, (_, n) => `<option ${misDias.cobro[i] === n + 1 ? 'selected' : ''}>${n + 1}</option>`).join('');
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
    if (!confirm(cuenta.conSesion() ? '¿Borrar tus bancos y tus días, acá y en tu cuenta? También se borran tus tarjetas, tu zona y tus gustos, y se apagan los avisos.' : '¿Borrar tus bancos, tus tarjetas, tus días, tu zona y tus gustos?')) return;
    misBancos.clear(); misDias.compras = []; misDias.cobro = [];
    guardarTarjetas({ bancos: {} });
    misGustos = []; miSemana.olvidar(); elegirZona(null);
    try { localStorage.removeItem(CLAVE); localStorage.removeItem(CLAVE_DIAS); localStorage.removeItem(CLAVE_GUSTOS); localStorage.removeItem('promos.montos'); } catch { /* nada guardado */ }
    $('soloMios').checked = false;
    pintarPerfil();
    cuenta.cambio();
    avisos.apagarTodo();
  };
}

function guardarDias() {
  misDias.compras = [...$('diasCompra').querySelectorAll('input:checked')].map((x) => Number(x.value));
  misDias.cobro = enteros([Number($('cobro1').value), Number($('cobro2').value)], 31);
  guardar(CLAVE_DIAS, misDias);
  cuenta.cambio();
  pintarMisDias(); pintarResumen();
}

// ---------- Animaciones ----------
const ESQUELETO = '<li class="tarjeta esqueleto" aria-hidden="true"><div class="tapa"></div><i></i><i></i></li>'.repeat(6);

/** Entrada en cascada, solo de las tarjetas que no estaban antes en la lista. */
const vistas = new WeakMap();
function animarLista(ul) {
  const antes = vistas.get(ul) ?? new Set();
  const ahora = new Set();
  let i = 0;
  for (const li of ul.querySelectorAll('.tarjeta[data-id]')) {
    ahora.add(li.dataset.id);
    if (!antes.has(li.dataset.id) && i < 10) { li.style.setProperty('--i', i++); li.classList.add('entra'); }
  }
  vistas.set(ul, ahora);
}

function pintarRubros() {
  const boton = (id, nombre) =>
    `<button type="button" class="rubro ${id === rubroElegido ? 'activo' : ''}" data-rubro="${id}" aria-pressed="${id === rubroElegido}">
      <span>${icono(id || 'todo')}</span>${esc(nombre)}</button>`;
  $('rubros').innerHTML = boton('', 'Todo') + rubrosLista.map((r) => boton(r.id, NOMBRE_CORTO[r.id] ?? r.nombre.split(' y ')[0])).join('');
  $('rubros').onclick = (ev) => {
    const b = ev.target.closest('.rubro');
    if (!b) return;
    const x = $('rubros').scrollLeft;
    rubroElegido = b.dataset.rubro;
    pintarRubros();
    $('rubros').scrollLeft = x;
    refrescar();
  };
}

const OTROS_NOMBRES = { provincia: 'cuenta dni bapro', mercadopago: 'mp', nacion: 'bna', naranjax: 'tarjeta naranja', amex: 'american express', bancor: 'cordoba', bbva: 'frances' };
const MAS_USADOS = ['mercadopago', 'galicia', 'santander', 'bbva', 'nacion', 'provincia', 'macro', 'naranjax', 'uala', 'modo'];
function alternarBanco(id, si) {
  si ? misBancos.add(id) : misBancos.delete(id);
  guardar(CLAVE, [...misBancos]);
  // Banco nuevo: puede ser ese "otro lado" donde cobra. Se vuelve a preguntar en vez de suponer que no.
  guardarTarjetas(si && misTarjetas.cobra?.length === 0 ? { ...misTarjetas, cobra: undefined } : soloDeBancos(misTarjetas, misBancos));
  cuenta.cambio();
  pintarBotonBancos(); pintarElegidos();
}
function pintarElegidos() {
  const mios = entidades.filter((e) => misBancos.has(e.id));
  $('elegidos').innerHTML = mios.map((e) => `<button type="button" data-banco="${e.id}" aria-label="Sacar ${esc(e.nombre)}">${esc(e.nombre)}${icono('cerrar')}</button>`).join('');
  formTarjetas.pintar(mios, misTarjetas);
  for (const d of $('misBancos').querySelectorAll('details')) { const n = d.querySelectorAll('input:checked').length; d.querySelector('b').textContent = n ? `${n} ${n === 1 ? 'elegido' : 'elegidos'}` : ''; }
  pintarResumen();
}
function pintarDialogoBancos() {
  const ficha = (e) => `<label class="chip-banco"><input type="checkbox" value="${e.id}" ${misBancos.has(e.id) ? 'checked' : ''}>
    <span class="logo" style="--c:${COLORES[e.id] ?? '#64748b'}">${icono({ banco: 'banco', billetera: 'billete', tarjeta: 'tarjeta' }[e.tipo] ?? 'shopping')}</span>
    <span class="nombre">${esc(e.nombre)}${e.fuente ? '' : '<small>sin datos todavía</small>'}</span><span class="tilde">${icono('tilde')}</span></label>`;
  const chips = (l) => `<div class="chips">${l.map(ficha).join('')}</div>`;
  const todos = entidades.filter((e) => e.id !== 'todos');
  const q = plano($('buscarBanco').value.trim());
  if (q) {
    const l = todos.filter((e) => plano(`${e.nombre} ${OTROS_NOMBRES[e.id] ?? ''}`).includes(q));
    $('misBancos').innerHTML = l.length ? chips(l) : '<p class="perfil-ayuda">No está en la lista. Probá con otro nombre, o elegí la tarjeta (Visa, Mastercard).</p>';
  } else {
    const usados = MAS_USADOS.map((id) => todos.find((e) => e.id === id)).filter(Boolean);
    const abiertos = new Set([...$('misBancos').querySelectorAll('details[open]')].map((d) => d.dataset.tipo));
    $('misBancos').innerHTML = `<h3 class="subtitulo">Los más usados</h3>${chips(usados)}` + Object.entries(TIPOS).map(([tipo, titulo]) => {
      const l = todos.filter((e) => grupoDe(e) === tipo && !MAS_USADOS.includes(e.id));
      return l.length ? `<details class="mas-bancos" data-tipo="${tipo}" ${abiertos.has(tipo) ? 'open' : ''}><summary><span>${tipo === 'otras' || tipo === 'tarjeta' ? titulo : `Más ${titulo.toLowerCase()}`}</span><b></b>${icono('derecha')}</summary>${chips(l)}</details>` : '';
    }).join('');
  }
  $('misBancos').onchange = (ev) => alternarBanco(ev.target.value, ev.target.checked);
  pintarElegidos();
}

function pintarBotonBancos() {
  const n = misBancos.size;
  $('bancosBoton').textContent = n ? `Mi perfil (${n})` : 'Mi perfil';
  $('soloMios').disabled = !n;
  $('opcionMios').hidden = !n;
  if (!n) $('soloMios').checked = false;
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
  $('avisos').innerHTML = avisos.map(([id, f]) => `<p class="aviso" role="status">${icono('aviso')} <b>${nombre(id)}</b>: ${esc(problema(f))}. Sus promos pueden estar desactualizadas.</p>`).join('');
  $('fuentes').innerHTML = fuentes.length
    ? `<p>${Number(cat.total ?? 0).toLocaleString('es-AR')} promos de ${fuentes.length} fuentes.</p><ul>${fuentes.map(([id, f]) =>
      `<li><span>${nombre(id)}</span><span>${Number(f.cantidad).toLocaleString('es-AR')} · ${new Date(f.ultimaLectura).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}${problema(f) ? ` · <b>${esc(problema(f))}</b>` : ''}</span></li>`).join('')}</ul>`
    : '<p>Todavía no hay datos: corré <code>npm run actualizar</code>.</p>';
}

// ---------- Qué se muestra: portada (sin búsqueda) o resultados ----------
const items = new Map(); // id -> promo u oferta ya dibujada (para abrir el detalle)
function refrescar() {
  avisoAbierto = false;
  if (vista === 'comercio') return comercio.pintar();
  if (vista !== 'bancos') return;
  const buscando = Boolean(/[\p{L}\p{N}]/u.test($('q').value) || rubroElegido || $('soloHoy').checked || $('soloMios').checked);
  $('portada').hidden = buscando;
  $('busqueda').hidden = !buscando;
  $('opcionHoy').hidden = !buscando;
  if (buscando) buscar(); else pintarPortada();
}
const nuevaBusqueda = refrescar;

function textoDia(fecha, dia) {
  const cuando = fecha === fechaLocal() ? `Hoy ${dia}` : fecha === fechaLocal(1) ? `Mañana ${dia}` : `El ${dia}`;
  $('hoyTexto').textContent = `${cuando} ${fechaCorta(fecha)}`;
  return cuando;
}

/** Lista que se va completando al bajar, sin redibujar lo que ya está. */
function listaLarga(ul, boton, lista, dibujar) {
  let hechas = 0; let solas = 0;
  const vigia = new IntersectionObserver((e) => { if (e[0].isIntersecting && solas < AUTOMATICAS) { solas++; sumar(); } }, { rootMargin: '700px' });
  function sumar() {
    const tanda = lista.slice(hechas, hechas + TANDA);
    if (!hechas) ul.innerHTML = '';
    ul.insertAdjacentHTML('beforeend', tanda.map(dibujar).join(''));
    hechas += tanda.length;
    animarLista(ul);
    boton.hidden = hechas >= lista.length;
    // Se vuelve a mirar: si la tanda nueva no llenó la pantalla, sigue con otra.
    vigia.disconnect();
    if (!boton.hidden) vigia.observe(boton);
  }
  boton._vigia?.disconnect(); boton._vigia = vigia;
  boton.onclick = () => { solas = 0; sumar(); };
  sumar();
}

let pedido = 0;
const paraApi = () => (hayDetalle(misTarjetas) ? { tarjetas: JSON.stringify(misTarjetas) } : {}); // solo con npm start, en tu PC
async function pintarPortada() {
  const n = ++pedido;
  const fecha = $('fecha').value;
  const bancos = [...misBancos];
  let r;
  try {
    r = estatico ? estatico.armar(estatico.portada, { fecha, bancos, tarjetas: misTarjetas })
      : await fetch(`api/portada?${new URLSearchParams({ fecha, bancos: bancos.join(','), ...paraApi() })}`).then((x) => x.json());
  } catch { if (n === pedido) $('portada').innerHTML = vacio('No se pudo conectar', 'Probá de nuevo en un rato.', 'aviso'); return; }
  if (n !== pedido) return;
  const dia = DIAS[diaSemana(fecha) - 1];
  const cuando = textoDia(fecha, dia);
  const fila = (titulo, lista, dibujar, extra = '') => `<section class="fila"><header><h2>${esc(titulo)}</h2>${extra}</header>
    <div class="riel"><ul class="carril">${lista.map(dibujar).join('')}</ul><button type="button" class="flecha" aria-label="Ver más de ${esc(titulo)}">${icono('derecha')}</button></div></section>`;
  const verTodo = (attr) => `<button type="button" class="ver-todo" ${attr}>Ver todo${icono('derecha')}</button>`;
  const bienvenida = misBancos.size ? '' : `<section class="bienvenida"><span class="bienvenida-ico"><img class="rata" src="rata.svg" alt="" width="64" height="64"></span><div><h2>Bienvenida al Club de la Rata</h2>
    <p>Acá ser rata es un elogio. Marcá tus bancos y te mostramos solo lo que podés usar. Sin crear cuenta.</p></div><button type="button" class="boton-principal" id="bienvenidaBoton">Elegir</button></section>`;
  // Según lo que compró y guardó. Se calcula acá: el historial no sale del dispositivo.
  const yaEstan = new Set(r.mejores.map((x) => x.id));
  const paraVos = recomendar([...(r.terminan ?? []), ...r.filas.flatMap((f) => f.items), ...r.mas].filter((x) => x.loTengo !== false && !yaEstan.has(x.id)), { compras, guardadas, hoy: fechaLocal() });
  // Lo que le interesa va antes.
  r.filas.sort((a, b) => Number(misGustos.includes(b.rubro)) - Number(misGustos.includes(a.rubro)));
  const filas = r.filas.map((f) => fila(TITULO_FILA[f.rubro] ?? f.rubro, f.items, tarjeta, verTodo(`data-ir-rubro="${f.rubro}"`)));
  $('portada').innerHTML = r.mejores.length || r.mas.length
    ? (r.mejores.length ? fila(misBancos.size ? `Lo mejor para vos ${fecha === fechaLocal() ? 'hoy' : `el ${dia}`}` : `Lo mejor ${fecha === fechaLocal() ? 'de hoy' : `del ${dia}`}`, r.mejores, tarjeta) : '') +
      bienvenida + '<section class="fila semana" id="semana" aria-label="Mi semana"></section>' + (estatico && miZona ? `<div id="filaCerca"><div class="fila"><header><h2>${esc(`Cerca de ${cercaDe()}`)}</h2></header><ul class="carril">${ESQUELETO}</ul></div></div>` : '') + (paraVos.length >= 2 ? fila('Para vos, por lo que comprás', paraVos, tarjeta) : '') + (r.terminan?.length ? fila('Corré, rata: se terminan', r.terminan, tarjeta) : '') + filas.slice(0, 1).join('') + '<div id="filaOfertas"></div>' + filas.slice(1).join('') +
      '<section class="fila"><header><h2>Seguí hurgando</h2></header><ul class="grilla" id="mas"></ul><button id="verMasPortada" class="boton-secundario ver-mas" type="button" hidden>Ver más promos</button></section>'
    : `<ul class="grilla">${vacio(`No hay promos ${cuando.toLowerCase()}`, 'Probá con otro día.')}</ul>`;
  for (const ul of $('portada').querySelectorAll('.carril')) { animarLista(ul); ul.onscroll = () => ajustarFlecha(ul); ajustarFlecha(ul); }
  if ($('semana')) miSemana.pintar();
  if ($('mas')) listaLarga($('mas'), $('verMasPortada'), r.mas, tarjeta);
  // Lo cercano necesita la lista completa: llega cuando termina de bajar.
  if ($('filaCerca')) enFondo('cerca', { punto: { lat: miZona.lat, lon: miZona.lon }, fecha, bancos, tarjetas: misTarjetas, gustos: misGustos }).then((c) => {
    if (n !== pedido || !$('filaCerca')) return;
    const titulo = `Cerca de ${cercaDe()}`;
    const publican = !bancos.length || bancos.some((b) => ['galicia', 'ciudad'].includes(b));
    $('filaCerca').innerHTML = c.promos.length ? fila(titulo, c.promos, tarjeta)
      : `<section class="fila"><header><h2>${esc(titulo)}</h2></header><p class="sin-cerca">${publican ? `No encontré locales adheridos cerca para ${cuando.toLowerCase().replace(/^el /, 'el ')}. Probá con otro día.` : 'Tus bancos no publican la dirección de sus locales, así que no puedo decirte cuáles te quedan cerca. Por ahora la publican Galicia y Ciudad.'}</p></section>`;
    for (const ul of $('filaCerca').querySelectorAll('.carril')) { animarLista(ul); ul.onscroll = () => ajustarFlecha(ul); ajustarFlecha(ul); }
  }, () => { if (n === pedido) $('filaCerca')?.remove(); });
  // Las ofertas de Telegram llegan aparte: si no hay, la fila no aparece.
  await traerOfertas();
  if (n !== pedido || !$('filaOfertas')) return;
  const nuevas = ofertas.filter((o) => o.precio || o.cupon).slice(0, 14);
  if (nuevas.length >= 3) $('filaOfertas').innerHTML = fila('Ofertas recién publicadas', nuevas, tarjetaOferta, verTodo('data-ir-ofertas'));
  for (const ul of $('filaOfertas').querySelectorAll('.carril')) { ul.onscroll = () => ajustarFlecha(ul); ajustarFlecha(ul); }
}
function ajustarFlecha(ul) { ul.nextElementSibling?.classList.toggle('fin', ul.scrollLeft + ul.clientWidth >= ul.scrollWidth - 8); }

const vacio = (titulo, texto, ico = 'buscar') => `<li class="vacio">${ico === 'aviso' ? icono(ico) : '<img class="rata" src="rata.svg" alt="" width="104" height="104">'}<p><b>${esc(titulo)}</b></p><p>${esc(texto)}</p></li>`;

async function buscar() {
  const n = ++pedido;
  const q = $('q').value.trim().slice(0, 100);
  const op = { q, fecha: $('fecha').value, bancos: [...misBancos], tarjetas: misTarjetas, rubro: rubroElegido || undefined, soloHoy: $('soloHoy').checked, soloMios: $('soloMios').checked, limite: q ? 600 : 3000 };
  $('resultados').setAttribute('aria-busy', 'true');
  if (!$('resultados').children.length) $('resultados').innerHTML = ESQUELETO;
  let r;
  try {
    if (estatico) r = await enFondo('buscar', op);
    else {
      const p = new URLSearchParams({ q, fecha: op.fecha, bancos: op.bancos.join(','), limite: '600', ...paraApi() });
      if (op.rubro) p.set('rubro', op.rubro);
      if (op.soloHoy) p.set('hoy', '1');
      if (op.soloMios) p.set('mios', '1');
      r = await fetch(`api/promos?${p}`).then((x) => x.json());
    }
  } catch {
    if (n !== pedido) return;
    $('resultados').removeAttribute('aria-busy'); $('estado').textContent = ''; pintarComercios([]);
    $('resultados').innerHTML = vacio('No se pudo conectar', 'Probá de nuevo en un rato.', 'aviso'); $('verMas').hidden = true; return;
  }
  if (n !== pedido) return; // llegó una respuesta vieja
  $('resultados').removeAttribute('aria-busy');
  const cuando = textoDia(r.fecha, r.dia);
  const sirven = r.hoyTuyas ?? 0;
  pintarComercios(q ? r.comercios : []);
  if (!r.total) {
    $('estado').innerHTML = '';
    $('resultados').innerHTML = vacio(`Ni la rata más rata encontró promos${q ? ` para “${q}”` : ''}`, 'Probá con otro nombre, otro rubro o sacá algún filtro.');
    $('verMas')._vigia?.disconnect(); $('verMas').hidden = true;
    return;
  }
  $('estado').innerHTML = `<span class="numero">${sirven.toLocaleString('es-AR')}</span> ${misBancos.size ? 'te sirven' : 'sirven'} ${cuando.toLowerCase()} <span class="de">de ${r.total.toLocaleString('es-AR')} promos${q ? ` para “${esc(q)}”` : ''}</span>`;
  // Primero las que sirven, después el resto.
  const sirve = (x) => x.estado.hoy && x.loTengo !== false;
  const buenas = r.resultados.filter(sirve);
  // Mirando un rubro sin buscar un nombre: adelante lo más conocido (los puntos de la portada).
  if (!q && estatico) {
    const pts = new Map(estatico.portada.map((p) => [p.id, p.pts]));
    buenas.sort((a, b) => (pts.get(b.id) ?? 0) - (pts.get(a.id) ?? 0));
  }
  const otras = r.resultados.filter((x) => !sirve(x));
  if (otras.length) otras[0] = { ...otras[0], separador: buenas.length ? `Otros días${otras.some((x) => x.falta) ? ', tarjetas' : ''} o bancos que no tenés` : `Ninguna te sirve ${cuando.toLowerCase()}. Estas son para otros días${otras.some((x) => x.falta) ? ', tarjetas' : ''} o bancos` };
  listaLarga($('resultados'), $('verMas'), [...buenas, ...otras], (x) => (x.separador ? `<li class="separador">${esc(x.separador)}</li>` : '') + tarjeta(x));
}

// ---------- Al tocar un aviso ----------
let avisoAbierto = false; // que sincronizar la cuenta o volver a la app no lo tape
function recibirAvisos() {
  const deLaDireccion = idsDeAviso(location.hash);
  if (deLaDireccion.length) { history.replaceState(null, '', location.pathname + location.search); abrirAviso(deLaDireccion); }
  navigator.serviceWorker?.addEventListener('message', ({ data }) => { if (data?.tipo === 'aviso' && Array.isArray(data.ids)) abrirAviso(data.ids); });
  navigator.serviceWorker?.startMessages();
}
/** Muestra las promos que nombraba el aviso; si es una sola, abre su detalle. */
async function abrirAviso(ids) {
  for (const d of ['detalle', 'asistente', 'dialogoBancos']) if ($(d).open) await new Promise((listo) => { $(d).addEventListener('close', listo, { once: true }); $(d).close(); });
  $('q').value = ''; $('limpiar').hidden = true; rubroElegido = ''; pintarRubros();
  $('soloHoy').checked = $('soloMios').checked = false; $('fecha').value = fechaLocal();
  cambiarVista('bancos', true); elegirDia($('diaHoy')); scrollTo(0, 0);
  const n = ++pedido; avisoAbierto = true;
  $('portada').hidden = true; $('busqueda').hidden = false; $('estado').textContent = 'Las de tu aviso'; $('resultados').innerHTML = ESQUELETO; $('verMas').hidden = true;
  const lista = await enFondo('porIds', { ids, fecha: fechaLocal(), bancos: [...misBancos], tarjetas: misTarjetas }).catch(() => null);
  if (n !== pedido) return;
  if (!lista?.length) { refrescar(); return avisar(lista ? 'Las promos de ese aviso ya terminaron' : 'No se pudo abrir el aviso. Revisá tu conexión'); }
  listaLarga($('resultados'), $('verMas'), lista, tarjeta);
  if (lista.length === 1) abrirDetalle(lista[0].id);
}

// ---------- Tarjetas ----------
// El logo real tapa el dibujo; si falta o no carga, queda el dibujo de abajo.
const logoTapa = (f) => (/^[cl]-[0-9a-f]{10}\.(png|jpg|webp)$/.test(f ?? '') ? `<img class="logo-tapa ${f[0] === 'c' ? 'entera' : ''}" src="logos/${f}" alt="" loading="lazy" decoding="async">` : '');
document.addEventListener('error', (e) => { const c = e.target.classList;
  if (c?.contains('logo-tapa')) e.target.remove();
  if (c?.contains('foto')) { const t = e.target.closest('.tapa'); t?.classList.remove('con-foto'); for (const i of t?.querySelectorAll('.foto') ?? []) i.remove(); }
}, true);

function tapa(comercio, rubro, extra = '', logo = '') {
  const t = tapaDe(comercio, rubro);
  const largo = t.texto.length;
  const palabra = Math.max(...t.texto.split(/\s+/).map((w) => w.length));
  const tam = palabra > 12 || largo > 30 ? 'xs' : palabra > 9 || largo > 18 ? 's' : palabra > 7 || largo > 11 ? 'm' : 'l';
  return `<div class="tapa ${t.icono ? 'con-dibujo' : ''}" style="--fondo-tapa:${t.fondo};--letra:${t.letra}">${t.icono ? icono(t.icono, 'dibujo') : ''}<span class="nombre-tapa ${t.clase} ${tam}">${esc(t.texto)}</span>${logoTapa(logo)}${extra}</div>`;
}
const beneficio = (x) => (x.descuentoPct === 100 ? 'Gratis' : x.descuentoPct ? `${x.descuentoPct}% off` : x.cuotas ? `${x.cuotas} cuotas` : 'Promo');
const detalleBeneficio = (x) => (x.descuentoPct ? (x.cuotas ? `+ ${x.cuotas} cuotas` : '') : x.cuotas ? 'sin interés' : '');
const textoDias = (x) => (!x.dias?.length ? 'Todos los días' : x.dias.join() === '1,2,3,4,5' ? 'Lun a Vie' : x.dias.map((d) => DIAS_CORTOS[d - 1]).join(' · '));
const textoTope = (x) => (x.tope?.monto ? `Tope ${pesos(x.tope.monto)}${x.tope.frecuencia && !/^(?:por )?client/i.test(x.tope.frecuencia) ? ` ${x.tope.frecuencia.toLowerCase()}` : ''}` : '');
const pieSinTope = (x) => [textoDias(x), avisoTope(x)].filter(Boolean).join(' · ');
const sello = (id, nombre) => `<span class="sello" style="--c:${COLORES[id] ?? '#475569'}">${esc(nombre)}</span>`;
function estadoPromo(x) {
  if (x.loTengo === false) return ['no', x.falta ?? 'No lo tenés'];
  if (!x.estado.hoy) return ['otro', x.estado.cuando.replace(/^otro día: /, 'Solo ')];
  return x.loTengo === true && misBancos.size ? ['si', 'Te sirve'] : null;
}

/** Cuántos días le quedan (contando solo los que sirven); null si falta mucho, no empezó o no tiene fin. */
function diasQueQuedan(x) {
  const fin = x.vence ?? x.ultimo ?? x.hasta; const hoy = fechaLocal();
  if (!fin || (x.desde && x.desde > hoy)) return null;
  const n = Math.round((Date.parse(fin) - Date.parse(hoy)) / 86_400_000);
  return n >= 0 && n <= 2 ? n : null;
}
function textoVence(x) {
  const n = diasQueQuedan(x);
  if (n === null) return '';
  if (n === 0) return x.desde && x.desde === x.hasta ? 'Solo por hoy' : 'Vence hoy';
  return n === 1 ? 'Vence mañana' : `Vence el ${DIAS[diaSemana(x.vence ?? x.ultimo ?? x.hasta) - 1]}`;
}
const CORTO = { nuevos: 'Clientes nuevos', sueldo: 'Plan sueldo', jubilados: 'Jubilados', codigo: 'Con código', activar: 'Hay que activarla', online: 'Solo online', local: 'Solo en el local', stock: 'Hasta agotar stock' };
const textoCorto = (r) => CORTO[r.tipo] ?? r.texto.replace('Solo clientes o tarjetas ', 'Solo ').replace('Compra mínima ', 'Mínimo ');
const textoKm = (n) => (n < 1 ? 'a menos de 1 km' : `a unos ${Math.round(n)} km`);
const mayuscula = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
/** Debajo de la tarjeta: qué banco pide (las de MODO), si está por vencer y lo que más limita. El resto va en la ficha. */
function avisosTarjeta(x) {
  const v = textoVence(x); const r = x.requisitos?.[0];
  return v || r || x.soloBancos || x.aclara || x.cerca ? `<span class="avisos">${x.cerca ? `<span class="pide cerca">${icono('lugar')}${esc(mayuscula(textoKm(x.cerca.km)))}</span>` : ''}${x.soloBancos ? `<span class="pide">${esc(mayuscula(x.soloBancos))}</span>` : ''}${x.aclara ? `<span class="pide">${esc(x.aclara)}</span>` : ''}${v ? `<span class="vence">${icono('reloj')}${esc(v)}</span>` : ''}${r ? `<span class="pide">${esc(textoCorto(r))}</span>` : ''}</span>` : '';
}
/** En la ficha: todo lo que pide, en una lista. */
function bloquePide(x) {
  const v = textoVence(x);
  return (v ? `<p class="ficha-vence">${icono('reloj')}${esc(v)}</p>` : '') +
    (x.requisitos?.length || x.soloBancos || x.pideTarjeta ? `<section class="ficha-pide"><h3>Para usarla</h3><ul>${[...(x.soloBancos ? [{ texto: x.soloBancos === 'solo algunos bancos' ? 'Solo con algunos bancos: fijate en la página oficial si está el tuyo' : `${mayuscula(x.soloBancos)}, pagando desde MODO o la app del banco` }] : []), ...(x.pideTarjeta ? [{ texto: x.pideTarjeta }] : []), ...(x.requisitos ?? [])].map((r) => `<li>${icono('tilde')}<span>${esc(r.texto)}</span></li>`).join('')}</ul>${x.falta ? '<p>No coincide con lo que cargaste. <button type="button" class="enlace" data-mis-tarjetas>Revisar mis tarjetas</button></p>' : ''}</section>` : '');
}

function tarjeta(x) {
  items.set(x.id, x);
  const e = estadoPromo(x);
  return `<li class="tarjeta ${e && e[0] !== 'si' ? 'apagada' : ''}" data-id="${esc(x.id)}">
    <button type="button" class="abrir" aria-label="${esc(`${beneficio(x)} en ${x.comercio} con ${x.entidadNombre}${x.soloBancos ? `, ${x.soloBancos}` : ''}`)}">
      ${tapa(x.comercio, x.rubro, e ? `<span class="marca-estado ${e[0]}">${e[0] === 'si' ? icono('tilde') : ''}${esc(e[1])}</span>` : '', x.logo)}
      <span class="precio">${esc(beneficio(x))} <small>${esc(detalleBeneficio(x))}</small></span>
      <span class="donde">${claveComercio(x.comercio) ? `<span data-ir-comercio>${esc(x.comercio)}</span>` : esc(x.comercio)}</span>
      ${sello(x.entidad, x.entidadNombre)}
      <span class="pie">${esc(textoTope(x) || pieSinTope(x))}</span>
      ${avisosTarjeta(x)}
    </button>${botonGuardar(x.id)}</li>`;
}

/** Foto del lugar, para las ofertas de viaje que vienen sin foto propia. */
const destinoOferta = (o) => (o.tema === 'viajes' && !o.foto ? destinoDe(o.titulo) : null);

/** Tapa de una oferta: la foto entera sobre ella misma desenfocada; si no hay foto, el dibujo de su rubro. */
function tapaOferta(o, extra = '') {
  const rubro = rubroDeOferta(o);
  const t = (o.tienda && marcaDe(o.tienda)) || { fondo: tapaDe(o.titulo, rubro).fondo, letra: '#fff' };
  const foto = /^o-[0-9a-f]{10}\.(png|jpg|webp)$/.test(o.foto ?? '') ? ['fondo', 'frente'].map((c) => `<img class="foto ${c}" src="fotos/${o.foto}" alt="" loading="lazy" decoding="async">`).join('') : '';
  const destino = destinoOferta(o);
  if (destino) return `<div class="tapa con-dibujo con-foto lugar" style="--fondo-tapa:${t.fondo};--letra:#fff">${icono(rubro, 'dibujo centro')}<img class="foto lugar-foto" src="${destino.archivo}" alt="" loading="lazy" decoding="async"><span class="tienda">${esc(destino.nombre)}</span>${extra}</div>`;
  return `<div class="tapa con-dibujo ${foto ? 'con-foto' : ''} ${o.canal === 'ofertasssml' ? 'banner' : ''}" style="--fondo-tapa:${t.fondo};--letra:${t.letra}">${icono(rubro, 'dibujo centro')}${foto || logoTapa(o.logo)}${extra}</div>`;
}

function tarjetaOferta(o) {
  items.set(o.id, o);
  const plata = o.precio !== null && o.precio !== undefined ? `${o.moneda === 'USD' ? 'U$D ' : '$'}${Number(o.precio).toLocaleString('es-AR')}` : o.cupon ? 'Cupón' : 'Oferta';
  return `<li class="tarjeta oferta" data-id="${esc(o.id)}">
    <button type="button" class="abrir">
      ${tapaOferta(o, `${o.cupon ? `<span class="marca-estado cupon">${icono('cupon')}${esc(o.cupon)}</span>` : ''}${o.tienda && !o.foto && !destinoOferta(o) ? `<span class="tienda">${esc(o.tienda)}</span>` : ''}`)}
      <span class="precio">${plata}</span>
      <span class="donde">${esc(sinEmojis(o.titulo))}</span>
      <span class="pie">${o.foto && o.tienda ? `${esc(o.tienda)} · ` : ''}${hace(o.fecha)}</span>
      ${avisosTarjeta(o)}
    </button>${botonGuardar(o.id)}</li>`;
}
const sinEmojis = (s) => String(s ?? '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f]/gu, '').replace(/ {2,}/g, ' ').trim();

// ---------- Guardadas (solo en este dispositivo) ----------
const CLAVE_GUARDADAS = 'promos.guardadas';
const vigente = (x) => (x.canal ? (!x.vence || x.vence >= fechaLocal()) && Date.now() - Date.parse(x.fecha) < 7 * 86_400_000 : !x.hasta || (x.ultimo ?? x.hasta) >= fechaLocal());
let guardadas = (Array.isArray(leerGuardado(CLAVE_GUARDADAS)) ? leerGuardado(CLAVE_GUARDADAS) : []).filter((x) => x && typeof x.id === 'string' && (x.canal || x.comercio) && vigente(x))
  .map((x) => ({ ...x, id: idEstable(x) })).filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i).slice(0, 100);
const estaGuardada = (id) => guardadas.some((x) => x.id === id);
const botonGuardar = (id) => `<button type="button" class="guardar ${estaGuardada(id) ? 'activo' : ''}" aria-pressed="${estaGuardada(id)}" aria-label="Guardar">${icono('corazon')}</button>`;
const sinZona = (x) => { if (!x) return x; const { cerca, ...resto } = x; return resto; }; // lo guardado no dice dónde vive
function alternarGuardada(id) {
  const ya = estaGuardada(id);
  guardadas = ya ? guardadas.filter((x) => x.id !== id) : [sinZona(items.get(id)), ...guardadas].filter(Boolean).slice(0, 100);
  const quedo = guardar(CLAVE_GUARDADAS, guardadas);
  for (const b of document.querySelectorAll(`[data-id="${CSS.escape(id)}"] .guardar`)) { b.classList.toggle('activo', !ya); b.setAttribute('aria-pressed', String(!ya)); }
  avisar(ya ? 'La sacaste de Guardadas' : quedo ? 'Guardada en este dispositivo' : 'Tu navegador no deja guardar: se pierde al cerrar');
  if (vista === 'guardadas') pintarGuardadas();
}
function pintarGuardadas() {
  // El estado se recalcula: pudo cambiar el día desde que la guardaste.
  const hoy = fechaLocal();
  $('listaGuardadas').innerHTML = guardadas.map((x) => { try {
    if (x.canal) return tarjetaOferta(x);
    const empezo = !x.desde || x.desde <= hoy; const dia = !x.dias?.length || x.dias.includes(diaSemana(hoy));
    return tarjeta({ ...x, loTengo: null, estado: { hoy: empezo && dia, cuando: !empezo ? `Desde el ${fechaCorta(x.desde)}` : `Solo ${textoDias(x)}` } });
  } catch { return ''; /* una guardada rota no tapa al resto */ } }).join('') || vacio('Tu cueva está vacía', 'Tocá el corazón de una promo y guardala acá, como buena rata.', 'corazon');
}

// ---------- Mis compras (solo en este dispositivo) ----------
const CLAVE_COMPRAS = 'promos.compras';
let compras = validarCompras(leerGuardado(CLAVE_COMPRAS));
const plata = (n) => `$${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;
const verCompra = crearVista({ esc, icono, plata });
let abierta = null; // { id, que: 'editar' | 'reclamar' }
function verMisCompras(si) {
  $('listaGuardadas').hidden = si; $('panelCompras').hidden = !si;
  $('verCompras').setAttribute('aria-selected', String(si)); $('verGuardadas').setAttribute('aria-selected', String(!si));
  if (si) pintarCompras();
}
function pintarCompras() {
  const hoy = hoyAR(); const r = resumen(compras, hoy); const falta = verCompra.aDevolver(compras);
  if (!compras.length) { $('panelCompras').innerHTML = `<ul class="grilla">${vacio('Todavía no anotaste compras', 'Abrí una promo y tocá “La usé”. Te mostramos cuánto ahorraste y te recomendamos promos parecidas.')}</ul>`; return; }
  $('panelCompras').innerHTML = `<div class="ahorro"><img class="rata" src="rata.svg" alt="" width="64" height="64"><p>${r.ahorroMes ? `Este mes ahorraste <b>${plata(r.ahorroMes)}</b>` : `Este mes usaste <b>${r.delMes}</b> ${r.delMes === 1 ? 'promo' : 'promos'}`}
      <small>${r.ahorroTotal > r.ahorroMes ? `${plata(r.ahorroTotal)} en total. ` : ''}${falta ? `Te falta recibir ${plata(falta)} en reintegros. ` : ''}Es un cálculo aproximado, con el tope de cada promo.</small></p></div>
    ${verCompra.topes(compras, hoy)}
    <ul class="compras">${compras.map((c) => verCompra.fila(c, hoy, abierta)).join('')}</ul>
    <p class="nota-ficha">Tus compras se guardan solo en este dispositivo: no se suben a tu cuenta ni las ve nadie más.</p>
    <button type="button" class="enlace peligro" data-borrar-compras>Borrar todo el historial</button>`;
}
function guardarCompras(lista, mensaje) {
  compras = validarCompras(lista);
  avisar(guardar(CLAVE_COMPRAS, compras) ? mensaje : 'Tu navegador no deja guardar: se pierde al cerrar');
}
/** Al abrir la app: los reintegros que ya deberían haber llegado, de a uno. */
let reclamando = null;
function pintarPregunta(enfocar = false) {
  const html = verCompra.pregunta(compras, hoyAR(), reclamando);
  $('preguntaReintegro').hidden = !html; $('preguntaReintegro').innerHTML = html;
  if (enfocar) $('preguntaReintegro').querySelector('h2')?.focus();
}
$('preguntaReintegro').addEventListener('click', (ev) => {
  const que = ev.target.closest('[data-respuesta]')?.dataset.respuesta;
  if (ev.target.closest('[data-entendido]')) reclamando = null;
  else if (que) {
    const { compra: id } = ev.target.closest('[data-compra]').dataset;
    guardarCompras(responder(compras, id, que, hoyAR()), { si: '¡Plata en la cueva, rata!', todavia: 'Te volvemos a preguntar en una semana', no: 'Anotado. Te decimos cómo reclamar' }[que]);
    if (que === 'no') reclamando = id;
  } else return;
  pintarPregunta(true);
  if (vista === 'guardadas' && !$('panelCompras').hidden) pintarCompras();
});
$('verGuardadas').addEventListener('click', () => verMisCompras(false));
$('verCompras').addEventListener('click', () => verMisCompras(true));
$('panelCompras').addEventListener('click', (ev) => {
  const { quitar, editar: corregir, reclamar, llego } = ev.target.closest('[data-quitar], [data-editar], [data-reclamar], [data-llego]')?.dataset ?? {};
  if (quitar) { if (!confirm('¿Borrar esta compra? No se puede deshacer.')) return; abierta = null; guardarCompras(compras.filter((c) => c.id !== quitar), 'Compra borrada'); pintarCompras(); pintarPregunta(); }
  else if (llego) { abierta = null; guardarCompras(responder(compras, llego, 'si', hoyAR()), '¡Plata en la cueva, rata!'); pintarCompras(); }
  else if (corregir || reclamar) {
    const id = corregir ?? reclamar; const que = corregir ? 'editar' : 'reclamar';
    abierta = abierta?.id === id && abierta.que === que ? null : { id, que };
    pintarCompras();
    const li = $('panelCompras').querySelector(`.compras [data-editar="${CSS.escape(id)}"].quitar`)?.closest('li');
    if (abierta && corregir) li?.querySelector('form').monto.focus(); else li?.querySelector(corregir ? '.quitar' : '[data-reclamar]')?.focus();
  }
  else if (ev.target.closest('[data-borrar-compras]') && confirm('¿Borrar todas tus compras anotadas? No se puede deshacer.')) { abierta = reclamando = null; guardarCompras([], 'Historial borrado'); pintarCompras(); pintarPregunta(); }
});
$('panelCompras').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const d = leerFormulario(ev.target); const { compra: id } = ev.target.dataset;
  if (!d) return;
  abierta = null;
  guardarCompras(editar(compras, id, d), 'Compra corregida');
  pintarCompras(); pintarPregunta();
  $('panelCompras').querySelector(`.quitar[data-editar="${CSS.escape(id)}"]`)?.focus();
});
/** Lo escrito en el formulario de una compra; null si hay algo mal (y lo dice ahí mismo). */
function leerFormulario(form) {
  const falla = (t) => { const e = form.querySelector('.error'); e.textContent = t; e.hidden = false; return null; };
  const texto = form.monto.value.trim(); const monto = texto ? leerMontoGasto(texto) : null;
  if (texto && monto === null) return falla('Escribí solo el monto, por ejemplo 25.000.');
  const fecha = form.fecha.value;
  if (!fecha || fecha > hoyAR() || fecha < '2020-01-01') return falla('Revisá la fecha: tiene que ser hoy o un día anterior.');
  return { monto, fecha, como: form.como?.value };
}
function anotarCompra(form, x) {
  const d = leerFormulario(form);
  if (!d) return;
  const nueva = nuevaCompra({ ...x, beneficio: `${beneficio(x)} ${detalleBeneficio(x)}`.trim() }, d);
  // Lo que ahorró de verdad depende de lo que ya usó del tope.
  const todasLasCompras = validarCompras([nueva, ...compras]);
  const c = todasLasCompras.find((y) => y.id === nueva.id) ?? nueva;
  const r = topeRestante(c, todasLasCompras, hoyAR());
  guardarCompras(todasLasCompras, c.ahorro ? `¡Bien ahí, rata! Ahorraste ${plata(c.ahorro)}${r?.cada && r.queda === 0 ? ' y completaste el tope' : ''}` : c.ahorro === 0 ? 'Anotada. Ya habías usado todo el tope' : 'Compra anotada');
  $('detalle').close(); pintarPregunta();
  if (vista === 'guardadas') pintarCompras(); else if (vista === 'bancos' && !$('portada').hidden) pintarPortada();
}
let relojAviso;
function avisar(t) { $('aviso').textContent = t; $('aviso').classList.add('ver'); clearTimeout(relojAviso); relojAviso = setTimeout(() => $('aviso').classList.remove('ver'), 2200); }

// ---------- Detalle ----------
/** Las guardadas de antes no traen lo que ahora se calcula al armar la web: se lee de su letra chica. */
function leerLetra(x) { if (x.condiciones && !x.avisoTope && !x.cobro) Object.assign(x, leerCondiciones(x)); }
async function abrirDetalle(id) {
  const x = items.get(id);
  if (!x) return;
  const oferta = Boolean(x.canal);
  if (!oferta) leerLetra(x);
  const link = oferta ? urlSegura(x.url) || urlSegura(x.post) : urlSegura(x.url);
  const dato = (ico, t) => (t ? `<li>${icono(ico)}<span>${esc(t)}</span></li>` : '');
  const vigencia = x.hasta ? `${x.desde ? `Del ${fechaCorta(x.desde)} al` : 'Hasta el'} ${fechaCorta(x.hasta)}` : 'Sin fecha de fin';
  const medios = x.medios?.length ? x.medios.map((m) => m.replace(/-/g, ' ').replace('credito', 'crédito').replace('debito', 'débito')).join(', ') : '';
  const destino = oferta ? destinoOferta(x) : null;
  const cuerpo = oferta
    ? `<h2 id="detalleTitulo">${esc(sinEmojis(x.titulo))}</h2>
       <p class="precio grande">${x.precio !== null && x.precio !== undefined ? `${x.moneda === 'USD' ? 'U$D ' : '$'}${Number(x.precio).toLocaleString('es-AR')}` : ''}</p>
       <ul class="datos">${dato('cupon', x.cupon ? `Cupón: ${x.cupon}` : '')}${dato('shopping', x.tienda)}${dato('reloj', `${x.canalNombre}, ${hace(x.fecha)}`)}</ul>
       ${bloquePide(x)}
       <p class="condiciones">${esc(sinEmojis(String(x.texto ?? '').replace(x.titulo, '').replace(x.canalNombre ?? '', '')).slice(0, 500))}</p>
       ${destino ? `<p class="credito">Foto ilustrativa de ${esc(destino.nombre)}: <a href="${urlSegura(destino.pagina)}" target="_blank" rel="noopener noreferrer">${esc(destino.autor)}</a>, ${esc(destino.licencia)}, vía Wikimedia Commons (recortada).</p>` : ''}`
    : `<h2 id="detalleTitulo">${esc(x.comercio)}</h2>
       <p class="precio grande">${esc(beneficio(x))} <small>${esc(detalleBeneficio(x))}</small></p>
       <p>${sello(x.entidad, x.entidadNombre)}</p>
       <p class="titulo-promo">${esc(x.titulo)}</p>
       <ul class="datos">${dato('calendario', textoDias(x))}${`<li id="fichaTope" ${textoTope(x) || avisoTope(x) ? '' : 'hidden'}>${icono('billete')}<span>${esc(textoTope(x) || avisoTope(x))}</span></li>`}${dato('reloj', vigencia)}${dato('tarjeta', medios && `Pagando con ${medios}`)}${x.cerca ? dato('lugar', `Local más cercano: ${[x.cerca.dir, x.cerca.zona].filter(Boolean).join(', ')} (${textoKm(x.cerca.km)} de tu zona)`) : ''}</ul>
       <div id="fichaQueda">${verCompra.topeFicha(x, compras, hoyAR())}</div>
       ${bloquePide(x)}
       ${estatico && x.locales ? `<button type="button" class="boton-secundario ver-locales" data-locales>${icono('lugar')}Ver ${x.locales.n === 1 ? 'el local adherido' : `los ${x.locales.n.toLocaleString('es-AR')} locales adheridos`}</button>` : ''}
       <p class="nota-ficha">Antes de pagar, fijate que te aparezca en la app de tu banco: a veces la habilitan solo a algunos clientes.</p>
       <p class="condiciones" id="letraChica">${esc(x.condiciones ?? '')}</p>`;
  $('detalle').dataset.id = id;
  $('detalleCuerpo').innerHTML = `${oferta ? (x.foto || x.logo || destino ? tapaOferta(x) : '') : tapa(x.comercio, x.rubro, '', x.logo)}<button type="button" class="cerrar" data-cerrar aria-label="Cerrar">${icono('cerrar')}</button>
    <div class="detalle-texto">${cuerpo}</div>
    <div class="acciones">${link ? `<a class="boton-principal" href="${link}" target="_blank" rel="noopener noreferrer">${oferta ? 'Ir a la oferta' : 'Ver en la página oficial'}${icono('afuera')}</a>` : ''}
      ${oferta ? (urlSegura(x.post) ? `<a class="boton-secundario" href="${urlSegura(x.post)}" target="_blank" rel="noopener noreferrer">Ver en Telegram</a>` : '') : `<button type="button" class="boton-secundario" data-la-use>${icono('tilde')}La usé</button><button type="button" class="boton-secundario" data-comercio>Más de este lugar</button>`}
      <button type="button" class="boton-secundario" data-compartir>${icono('compartir')}Compartir</button></div>`;
  $('detalle').showModal();
  // La portada viene sin letra chica: se completa con la lista entera.
  if (!oferta && estatico && !x.condiciones) {
    const letra = await enFondo('letraChica', id).catch(() => null);
    if (letra && $('detalle').dataset.id === id && $('letraChica')) {
      x.condiciones = letra; $('letraChica').textContent = letra;
      leerLetra(x);
      const t = textoTope(x) || avisoTope(x);
      $('fichaTope').hidden = !t; $('fichaTope').querySelector('span').textContent = t;
      $('fichaQueda').innerHTML = verCompra.topeFicha(x, compras, hoyAR());
    }
  }
}

// ---------- Asistente ----------
let abrirPerfil = () => {};
const chat = crearChat({
  preguntar: (texto, ctx, ubicacion) => enFondo('preguntar', { texto, ctx, op: { hoy: fechaLocal(), bancos: [...misBancos], tarjetas: misTarjetas, ubicacion: ubicacion ?? (miZona ? { ...miZona, nombre: cercaDe() } : null) } }),
  esc, icono, urlSegura,
  elegirBancos: () => abrirPerfil(),
  fichas: (lista) => lista.map((x) => {
    items.set(x.id, x);
    const cuando = x.usarEl && x.usarEl !== fechaLocal() ? (x.usarEl === fechaLocal(1) ? 'Mañana' : `${DIAS_CORTOS[diaSemana(x.usarEl) - 1]} ${fechaCorta(x.usarEl)}`) : textoDias(x);
    return `<li><button type="button" class="ficha-chat" data-ficha="${esc(x.id)}">${tapa(x.comercio, x.rubro, '', x.logo)}
      <span><b>${esc(beneficio(x))} <small>${esc(detalleBeneficio(x))}</small></b><span class="donde">${esc(x.comercio)}</span>
      ${sello(x.entidad, x.entidadNombre)}<span class="pie">${esc([cuando, textoTope(x) || avisoTope(x)].filter(Boolean).join(' · '))}</span>${avisosTarjeta(x)}</span></button></li>`;
  }).join(''),
});

// ---------- Mi semana ----------
const irAlDia = (f) => { $('fecha').value = f; elegirDia(f === fechaLocal() ? $('diaHoy') : f === fechaLocal(1) ? $('diaManana') : null); scrollTo(0, 0); };
const miSemana = crearSemana({
  calcular: (montos) => (estatico ? estatico.semana(estatico.portada, { bancos: [...misBancos], tarjetas: misTarjetas, montos, preferidos: misDias.compras })
    : fetch(`api/semana?${new URLSearchParams({ ...montos, bancos: [...misBancos].join(','), dias: misDias.compras.join(','), ...paraApi() })}`).then((x) => x.json())),
  leer: leerGuardado, guardar, esc, icono, sello, avisos: avisosTarjeta, tope: textoTope, avisar,
  registrar: (x) => items.set(x.id, x),
  fecha: () => $('fecha').value,
  elegirBancos: () => abrirPerfil(),
  verDia: irAlDia,
  verCompra: (rubro, f) => { rubroElegido = rubro; pintarRubros(); $('rubros').querySelector('.activo')?.scrollIntoView({ inline: 'center', block: 'nearest' }); irAlDia(f); },
});

async function compartir(x) {
  const texto = x.canal ? sinEmojis(x.titulo) : `${beneficio(x)} ${detalleBeneficio(x)} en ${x.comercio} con ${x.entidadNombre}${x.soloBancos ? `, ${x.soloBancos}` : ''} (${textoDias(x)})`.replace(/ {2,}/g, ' ');
  const url = x.url || x.post;
  try {
    if (navigator.share) await navigator.share({ title: 'El Club de la Rata', text: texto, url });
    else { await navigator.clipboard.writeText(`${texto} ${url}`); avisar('Copiado para pegar donde quieras'); }
  } catch (e) { if (e.name !== 'AbortError') avisar('No se pudo compartir'); }
}
$('detalle').addEventListener('click', (ev) => {
  const x = items.get($('detalle').dataset.id);
  if (ev.target === $('detalle') || ev.target.closest('[data-cerrar]')) $('detalle').close();
  else if (ev.target.closest('[data-locales]')) { $('detalle').close(); chat.preguntar(`¿Qué locales de ${x.comercio} están adheridos con ${x.entidadNombre}?`); }
  else if (ev.target.closest('[data-compartir]')) compartir(x);
  else if (ev.target.closest('[data-mis-tarjetas]')) { $('detalle').close(); abrirPerfil(); formTarjetas.abrir(); }
  else if (ev.target.closest('[data-la-use]')) {
    if (!$('laUse')) $('detalleCuerpo').querySelector('.detalle-texto').insertAdjacentHTML('beforeend', verCompra.formulario(x, hoyAR()));
    $('laUse').scrollIntoView({ block: 'center' }); $('laUse').monto.focus();
  }
  else if (ev.target.closest('[data-comercio]')) { $('detalle').close(); $('asistente').close(); if (claveComercio(x.comercio)) return abrirComercio(x.comercio); $('q').value = x.comercio; $('limpiar').hidden = false; rubroElegido = ''; pintarRubros(); cambiarVista('bancos', true); scrollTo(0, 0); }
});
$('detalle').addEventListener('submit', (ev) => { ev.preventDefault(); const x = items.get($('detalle').dataset.id); if (x) anotarCompra(ev.target, x); });
document.addEventListener('click', (ev) => {
  const ficha = ev.target.closest('[data-ficha]');
  if (ficha) return abrirDetalle(ficha.dataset.ficha);
  const lugar = ev.target.closest('[data-comercio-clave]');
  if (lugar) return abrirComercio(lugar.dataset.comercioClave);
  const li = ev.target.closest('.tarjeta[data-id]');
  if (li && ev.target.closest('[data-ir-comercio]')) return abrirComercio(items.get(li.dataset.id).comercio);
  if (li && ev.target.closest('.guardar')) return alternarGuardada(li.dataset.id);
  if (li && ev.target.closest('.abrir')) return abrirDetalle(li.dataset.id);
  const rubro = ev.target.closest('[data-ir-rubro]')?.dataset.irRubro;
  if (rubro) { rubroElegido = rubro; pintarRubros(); $('rubros').querySelector('.activo')?.scrollIntoView({ inline: 'center', block: 'nearest' }); refrescar(); scrollTo(0, 0); }
  if (ev.target.closest('[data-ir-ofertas]')) cambiarVista('ofertas');
  const flecha = ev.target.closest('.flecha');
  if (flecha) flecha.previousElementSibling.scrollBy({ left: flecha.previousElementSibling.clientWidth * 0.8, behavior: 'smooth' });
});

// ---------- Ofertas (Telegram) ----------
const FILTROS_OFERTAS = [['', 'Todo', 'todo'], ['meli', 'Mercado Libre', 'shopping'], ['cupon', 'Con cupón', 'cupon'], ['unpeso', 'A $1', 'moneda'], ['viajes', 'Viajes', 'viajes']];
let ofertas = [];
let pedidoOfertas = null;
let filtroOferta = '';
let vista = 'bancos';
let fallaronOfertas = false;
const traerOfertas = () => (pedidoOfertas ??= fetch(ESTATICO ? 'datos/ofertas.json' : 'api/ofertas').then((r) => r.json()).then((d) => { ofertas = (d.ofertas ?? []).filter((o) => !o.vence || o.vence >= fechaLocal()); fallaronOfertas = false; }).catch(() => { pedidoOfertas = null; fallaronOfertas = true; }));

const textos = { bancos: '', ofertas: '', guardadas: '', comercio: '' }; // lo buscado en cada sección, por separado
function cambiarVista(v, conservar = false, quieta = false) {
  const otra = v !== vista;
  if (otra && vista === 'comercio' && !quieta) dejarComercio(v);
  if (otra && !conservar) { textos[vista] = $('q').value; $('q').value = textos[v]; $('limpiar').hidden = !textos[v]; }
  vista = v;
  if (v !== 'comercio') $(`vista${v[0].toUpperCase()}${v.slice(1)}`).dataset.lista = 'si';
  for (const [nombre, main, tab] of [['bancos', 'vistaBancos', 'tabBancos'], ['ofertas', 'vistaOfertas', 'tabOfertas'], ['guardadas', 'vistaGuardadas', 'tabGuardadas'], ['comercio', 'vistaComercio', null]]) {
    $(main).hidden = v !== nombre;
    if (!tab) continue;
    $(tab).classList.toggle('activo', v === nombre);
    if (v === nombre) $(tab).setAttribute('aria-current', 'page'); else $(tab).removeAttribute('aria-current');
  }
  $('q').placeholder = v === 'ofertas' ? 'Buscá una oferta' : 'Buscá un comercio';
  if (otra) scrollTo(0, 0);
  if (quieta) return; // vuelve a lo que ya estaba dibujado
  if (v === 'ofertas') mostrarOfertas(); else if (v === 'guardadas') { pintarGuardadas(); if (!$('panelCompras').hidden) pintarCompras(); } else refrescar();
}

// ---------- Página de un comercio (#comercio/mcdonalds) ----------
const comercio = crearComercio({
  raiz: $('vistaComercio'), esc, icono, tapa, sello, beneficio, detalleBeneficio, textoDias, textoTope: (x) => textoTope(x) || avisoTope(x), textoVence, textoCorto, mayuscula, fechaCorta, vacio, hoy: fechaLocal,
  color: (id) => COLORES[id] ?? '#475569',
  nombreRubro: (id) => rubrosLista.find((r) => r.id === id)?.nombre ?? '',
  conBancos: () => misBancos.size > 0,
  registrar: (x) => items.set(x.id, x),
  traer(nombre) {
    const op = { comercio: nombre, fecha: fechaLocal(), bancos: [...misBancos], tarjetas: misTarjetas };
    if (estatico) return enFondo('comercio', op);
    return fetch(`api/comercio?${new URLSearchParams({ nombre, fecha: op.fecha, bancos: op.bancos.join(','), ...paraApi() })}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  },
  volver() { if (history.state?.desdeLaApp) history.back(); else cambiarVista('bancos'); },
  elegirBancos: () => abrirPerfil(),
});
function comercioDeLaDireccion() {
  if (!location.hash.startsWith('#comercio/')) return '';
  try { return claveComercio(decodeURIComponent(location.hash.slice(10)).slice(0, 200)); } catch { return ''; /* dirección mal escrita */ }
}
// Lo que cambia lo dibujado: si sigue igual, al volver no se redibuja y quedás donde estabas.
const huellaVista = () => JSON.stringify([[...misBancos], fechaLocal(), $('fecha').value, miZona, misGustos]);
let huellaAlSalir = '';
function abrirComercio(nombre) {
  const clave = claveComercio(nombre);
  if (!clave || (vista === 'comercio' && clave === comercioDeLaDireccion())) return;
  history.replaceState({ ...history.state, vista, y: scrollY }, '');
  history.pushState({ desdeLaApp: true }, '', `#comercio/${encodeURIComponent(clave)}`);
  mostrarComercio();
}
function mostrarComercio(y = 0) {
  if (vista !== 'comercio') { huellaAlSalir = huellaVista(); cambiarVista('comercio', false, true); }
  comercio.abrir(comercioDeLaDireccion(), y);
}
/** Al pasar a otra sección con el menú: la dirección deja de ser la del comercio, y "atrás" vuelve a él. */
function dejarComercio(v) {
  history.replaceState({ ...history.state, y: scrollY }, '');
  history.pushState({ vista: v }, '', location.pathname + location.search);
}
addEventListener('popstate', () => {
  for (const d of ['detalle', 'asistente']) $(d).close();
  const { vista: v, y = 0 } = history.state ?? {};
  if (comercioDeLaDireccion()) return mostrarComercio(y);
  if (vista !== 'comercio') return;
  const va = ['bancos', 'ofertas', 'guardadas'].includes(v) ? v : ['ofertas', 'guardadas'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'bancos';
  // Si se entró directo al comercio, lo de atrás todavía no está dibujado.
  const igual = va === 'bancos' && huellaAlSalir === huellaVista() && $(`vista${va[0].toUpperCase()}${va.slice(1)}`).dataset.lista === 'si';
  cambiarVista(va, false, true);
  if (!igual) cambiarVista(va);
  scrollTo(0, y);
});
function pintarComercios(lista = []) {
  $('comercios').hidden = !lista.length;
  $('comercios').innerHTML = lista.map((c) => `<button type="button" data-comercio-clave="${esc(c.clave)}">${tapa(c.nombre, c.rubro, '', c.logo)}<span><b>${esc(c.nombre)}</b><small>${c.total === 1 ? 'Su promo' : `Sus ${c.total.toLocaleString('es-AR')} promos juntas`}</small></span>${icono('derecha')}</button>`).join('');
}

async function mostrarOfertas() {
  if (!ofertas.length) { $('listaOfertas').innerHTML = ESQUELETO; await traerOfertas(); }
  // Un filtro sin ninguna oferta no se muestra.
  for (const b of $('filtrosOfertas').children) b.hidden = b.dataset.filtro !== '' && !ofertas.some((o) => pasaFiltro(o, b.dataset.filtro));
  if (vista === 'ofertas') pintarOfertas();
}

function pasaFiltro(o, f) {
  if (f === 'meli') return o.tienda === 'Mercado Libre';
  if (f === 'cupon') return Boolean(o.conCupon ?? o.cupon);
  if (f === 'unpeso') return Boolean(o.unPeso);
  if (f === 'viajes') return o.tema === 'viajes' || o.tienda === 'Viajes';
  return true;
}

const plano = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function pintarOfertas() {
  const q = plano($('q').value.trim());
  const lista = ofertas.filter((o) => pasaFiltro(o, filtroOferta) && (!q || plano(`${o.titulo} ${o.texto}`).includes(q)));
  $('estadoOfertas').innerHTML = lista.length ? `<span class="numero">${lista.length.toLocaleString('es-AR')}</span> ofertas` : '';
  if (lista.length) return listaLarga($('listaOfertas'), $('verMasOfertas'), lista, tarjetaOferta);
  $('verMasOfertas')._vigia?.disconnect(); $('verMasOfertas').hidden = true;
  if (fallaronOfertas && !ofertas.length) { $('listaOfertas').innerHTML = vacio('No se pudieron cargar las ofertas', 'Revisá tu conexión y volvé a entrar.', 'aviso'); return; }
  $('listaOfertas').innerHTML = vacio('No hay ofertas que coincidan', 'Probá con otra palabra o sacá el filtro.');
}

function hace(iso) {
  if (Number.isNaN(Date.parse(iso))) return '';
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 60) return `hace ${Math.max(min, 1)} min`;
  if (min < 1440) return `hace ${Math.round(min / 60)} h`;
  const d = Math.round(min / 1440);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

$('filtrosOfertas').innerHTML = FILTROS_OFERTAS.map(([id, n, ico]) => `<button type="button" class="chip ${id === '' ? 'activo' : ''}" data-filtro="${id}">${icono(ico)}${n}</button>`).join('');
$('filtrosOfertas').onclick = (ev) => {
  const b = ev.target.closest('.chip');
  if (!b) return;
  filtroOferta = b.dataset.filtro;
  for (const x of $('filtrosOfertas').children) x.classList.toggle('activo', x === b);
  pintarOfertas();
};
$('tabBancos').addEventListener('click', () => cambiarVista('bancos'));
$('tabOfertas').addEventListener('click', () => cambiarVista('ofertas'));
$('tabGuardadas').addEventListener('click', () => cambiarVista('guardadas'));
$('q').addEventListener('input', () => { if (vista === 'ofertas') pintarOfertas(); else if (['guardadas', 'comercio'].includes(vista) && $('q').value) cambiarVista('bancos', true); });
for (const el of document.querySelectorAll('[data-ico]')) el.innerHTML = icono(el.dataset.ico);

iniciar().catch(() => { $('portada').innerHTML = `<ul class="grilla">${vacio('No se pudieron cargar las promos', 'Revisá tu conexión y volvé a abrir la app.', 'aviso')}</ul>`; });

// App instalable: el service worker solo funciona en localhost o https.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
