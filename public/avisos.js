// Avisos al celular, opcionales y apagados: prenderlos, elegir qué y apagarlos.
// En la cuenta se guarda lo mínimo: la dirección que da el navegador para recibir avisos y lo que se elige acá.
const CLAVE = null; // clave pública para los avisos: la completa scripts/construir-web.js al publicar
const MARCA = 'promos.avisos'; // { uid, endpoint } si este dispositivo los tiene prendidos
const MAX_DISPOSITIVOS = 5;
const MAX_COMERCIOS = 10;
const DESTINO = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\/[A-Za-z0-9_.\/:%=?&~+-]+$/; // igual en src/avisos/push.js

const marca = {
  ver: () => { try { return JSON.parse(localStorage.getItem(MARCA)); } catch { return null; } },
  poner: (m) => { try { m ? localStorage.setItem(MARCA, JSON.stringify(m)) : localStorage.removeItem(MARCA); } catch { /* modo privado */ } },
};

/** "McDonald's" -> "mcdonald s": igual que normalizar() de src/texto.js. */
export const limpiar = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9&]+/g, ' ').trim();
const junto = (s) => limpiar(s).replace(/\s+/g, '');

/** Lo que se puede guardar como comercio, o null. Sin números largos: nadie tiene que dejar acá un teléfono o una tarjeta. */
export function comercioValido(texto) {
  const c = limpiar(String(texto ?? '').replace(/['’´`]/g, '')).slice(0, 40).trim();
  return c.length >= 2 && !/\d{5}/.test(c.replace(/ /g, '')) ? c : null;
}

/** "#aviso=galicia%3A12,bbva%3A3" -> los códigos de promo. */
export function idsDeAviso(hash) {
  const m = /^#aviso=(.+)$/.exec(hash ?? '');
  if (!m) return [];
  try { return m[1].split(',').slice(0, 10).map(decodeURIComponent); } catch { return []; }
}

const textos = (v, max) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))].slice(0, max) : []);
const normal = (d) => ({
  dispositivos: (Array.isArray(d?.dispositivos) ? d.dispositivos : []).filter((x) => typeof x?.endpoint === 'string'),
  resumen: d ? d.resumen === true : true, favoritos: d?.favoritos === true,
  comercios: textos(d?.comercios, MAX_COMERCIOS), rubros: textos(d?.rubros, 14),
  ...(d?.enviado ? { enviado: d.enviado } : {}), // lo escribe solo el programa que manda: se devuelve igual
});
/** Suma este dispositivo; si ya hay cinco, sale el más viejo. `anterior`: la dirección que tenía antes. */
export function conDispositivo(datos, disp, anterior) {
  const d = normal(datos);
  return { ...d, dispositivos: [...d.dispositivos.filter((x) => x.endpoint !== disp.endpoint && x.endpoint !== anterior), disp].slice(-MAX_DISPOSITIVOS) };
}
/** null si no queda ninguno: ahí se borra todo. */
export function sinDispositivo(datos, endpoint) {
  const d = normal(datos);
  const dispositivos = d.dispositivos.filter((x) => x.endpoint !== endpoint);
  return dispositivos.length ? { ...d, dispositivos } : null;
}

/** 'si' | 'negado' | 'iphone' (falta agregarla a inicio) | 'no' */
export function soporte(w = window) {
  const n = w.navigator;
  if ('PushManager' in w && 'Notification' in w && 'serviceWorker' in n) return w.Notification.permission === 'denied' ? 'negado' : 'si';
  return /iPhone|iPad|iPod/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1) ? 'iphone' : 'no';
}

const NO_SE_PUEDE = {
  negado: 'Las notificaciones de esta página están bloqueadas. Si es una pestaña de incógnito o la abriste desde otra app (WhatsApp, Instagram), abrila en una pestaña común de tu navegador. Si no, tocá el ícono a la izquierda de la dirección → Permisos → Notificaciones → Permitir, y volvé a entrar acá.',
  iphone: 'En iPhone los avisos andan solo con la app en la pantalla de inicio: tocá Compartir, “Agregar a inicio”, abrila desde ahí y entrá con tu cuenta.',
  no: 'Este navegador no puede recibir avisos. Probá con Chrome, Edge, Firefox o Safari actualizados.',
};
const falla = (mensaje) => Object.assign(new Error(mensaje), { propio: true });
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/**
 * @param {{ caja: HTMLElement, esc: (s: any) => string, icono: (id: string) => string, conexion: () => {db: any, base: any, uid: string} | null,
 *   tieneBancos: () => boolean, rubros: () => {id: string, nombre: string}[], buscarComercio: (q: string) => Promise<string> }} app
 */
export function crearAvisos({ caja, esc, icono, conexion, tieneBancos, rubros, buscarComercio }) {
  let datos = null;      // lo guardado en la cuenta
  let leido = false;     // hasta no leerlo no se ofrece cambiarlo
  let prendido = false;  // en este dispositivo
  let ocupado = false;
  let mensaje = '';
  let reloj;
  let turno = Promise.resolve(); // los cambios van de a uno

  const enOrden = (f) => { const r = turno.then(f); turno = r.catch(() => {}); return r; };
  const registro = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(falla('La app todavía se está instalando. Probá de nuevo en unos segundos.')), 8000))]);
  const suscripcion = async () => (await registro()).pushManager.getSubscription();
  const documento = (c) => c.db.doc(c.base, 'avisos', c.uid);

  /** Lee, cambia y guarda sin pisar lo que haga otro dispositivo a la vez. `cambio` devuelve null para borrar. */
  async function cambiar(cambio) {
    const c = conexion();
    if (!c) throw falla('Entrá con tu cuenta para usar los avisos.');
    const nuevo = await c.db.runTransaction(c.base, async (t) => {
      const s = await t.get(documento(c));
      const antes = s.exists() ? s.data() : null;
      const despues = cambio(antes);
      if (despues) t.set(documento(c), despues); else if (antes) t.delete(documento(c));
      return despues;
    });
    datos = nuevo ? normal(nuevo) : null; leido = true;
  }

  async function suscribir() {
    const pm = (await registro()).pushManager;
    let s = await pm.getSubscription();
    // De otra cuenta o con una clave anterior: se empieza de cero.
    if (s && (marca.ver()?.uid !== conexion()?.uid || !s.options?.applicationServerKey || b64(s.options.applicationServerKey) !== CLAVE)) { await s.unsubscribe(); s = null; }
    s ??= await pm.subscribe({ userVisibleOnly: true, applicationServerKey: deB64(CLAVE) });
    if (!DESTINO.test(s.endpoint) || s.endpoint.length > 1000) { await s.unsubscribe(); throw falla(NO_SE_PUEDE.no); }
    return { endpoint: s.endpoint, p256dh: b64(s.getKey('p256dh')), auth: b64(s.getKey('auth')) };
  }
  /** Corta los avisos acá aunque no haya red: el próximo envío va a decir que ya no existe y se borra solo. */
  async function cortar() {
    prendido = false; marca.poner(null);
    if (soporte() === 'si' || soporte() === 'negado') await suscripcion().then((s) => s?.unsubscribe()).catch(() => {});
  }

  async function prender() {
    if (!tieneBancos()) throw falla('Primero marcá tus bancos en “Bancos”, así te avisamos solo lo que podés usar.');
    const permiso = await Notification.requestPermission(); // lo primero: Safari lo exige pegado al toque
    if (permiso !== 'granted') throw falla(permiso === 'denied' ? NO_SE_PUEDE.negado : 'Sin tu permiso no se prenden. Podés probar de nuevo cuando quieras.');
    const uid = conexion()?.uid;
    if (!uid) throw falla('Entrá con tu cuenta para usar los avisos.');
    const anterior = marca.ver()?.endpoint;
    const disp = await suscribir();
    try { await cambiar((d) => conDispositivo(d, disp, anterior)); } catch (e) { await cortar(); throw e; }
    marca.poner({ uid, endpoint: disp.endpoint }); prendido = true;
    mensaje = 'Listo, avisos prendidos en este dispositivo.';
  }
  async function apagar() {
    clearTimeout(reloj);
    const endpoint = marca.ver()?.endpoint ?? (await suscripcion().catch(() => null))?.endpoint;
    await cortar();
    if (endpoint) await cambiar((d) => (d ? sinDispositivo(d, endpoint) : null));
    mensaje = 'Avisos apagados en este dispositivo.';
  }

  /** Un cambio pedido desde la pantalla: muestra que está trabajando y qué pasó. */
  const hacer = (f, siFalla) => enOrden(async () => {
    ocupado = true; mensaje = ''; pintar();
    try { await f(); } catch (e) { mensaje = e.propio ? e.message : siFalla; }
    ocupado = false; pintar();
  });

  function guardarGustos() {
    clearTimeout(reloj);
    const { resumen, favoritos, comercios, rubros: r } = datos;
    reloj = setTimeout(() => enOrden(async () => {
      if (!prendido) return;
      try { await cambiar((d) => (d ? { ...normal(d), resumen, favoritos, comercios, rubros: r } : null)); mensaje = 'Guardado.'; }
      catch { mensaje = 'No se pudo guardar. Revisá tu conexión y probá de nuevo.'; await leer().catch(() => {}); }
      decir();
    }), 600);
  }

  async function leer() {
    const c = conexion();
    if (!c) return;
    const s = await c.db.getDoc(documento(c));
    datos = s.exists() ? normal(s.data()) : null; leido = true;
    const m = marca.ver();
    prendido = Boolean(m && m.uid === c.uid && soporte() === 'si' && Notification.permission === 'granted' && datos?.dispositivos.some((d) => d.endpoint === m.endpoint));
  }

  const listo = () => { if (mensaje === 'Cargando…') mensaje = ''; pintar(); };
  function decir() { const p = caja.querySelector('#avisosMensaje'); if (p) p.textContent = mensaje; }
  const llave = (id, si, titulo, ayuda) => `<label class="llave"><span><b>${titulo}</b><small>${ayuda}</small></span><input type="checkbox" role="switch" id="${id}" ${si ? 'checked' : ''} ${ocupado ? 'disabled' : ''}></label>`;

  function pintar() {
    caja.hidden = !CLAVE;
    if (!CLAVE) return;
    const foco = caja.contains(document.activeElement) ? document.activeElement : null;
    const volver = foco?.id ? `#${foco.id}` : foco?.value && foco.closest('#avisosRubros') ? `#avisosRubros input[value="${foco.value}"]` : null;
    const escrito = caja.querySelector('#avisosComercio')?.value ?? '';
    const s = soporte();
    const titulo = `<h3 id="avisosTitulo">Avisos al celular</h3>`;
    if (!conexion()) { caja.innerHTML = `${titulo}<p class="perfil-ayuda">Un resumen de las promos que te sirven hoy. Son opcionales y están apagados. Para prenderlos, entrá con Google.</p>`; return; }
    if (!leido) { caja.innerHTML = `${titulo}<p id="avisosMensaje" class="perfil-ayuda" role="status"></p>`; mensaje ||= 'Cargando…'; decir(); return; }
    if (s !== 'si') { caja.innerHTML = `${titulo}<p class="perfil-ayuda">${NO_SE_PUEDE[s]}</p>${datos ? '<button type="button" id="avisosNinguno" class="enlace">Apagarlos en todos mis dispositivos</button>' : ''}<p id="avisosMensaje" class="cuenta-mensaje" role="status"></p>`; decir(); return; }
    const d = datos ?? normal(null);
    const otros = d.dispositivos.length - (prendido ? 1 : 0);
    caja.innerHTML = `${titulo}
      ${llave('avisosAca', prendido, 'Avisos en este dispositivo', 'Como mucho uno por día, entre las 8 y las 21, sin hora exacta. Si no hay nada nuevo, no llega.')}
      <p id="avisosMensaje" class="cuenta-mensaje" role="status"></p>
      ${prendido ? `${llave('avisosResumen', d.resumen, 'Resumen del día', 'Las mejores de hoy para tus bancos.')}
      ${llave('avisosFavoritos', d.favoritos, 'Mis comercios y rubros', 'Van primero cuando tienen promo ese día.')}
      <div class="avisos-gustos" ${d.favoritos ? '' : 'hidden'}>
        <div id="avisosRubros" class="gustos" role="group" aria-label="Rubros">${rubros().map((r) => `<label class="chip opcion"><input type="checkbox" value="${esc(r.id)}" ${d.rubros.includes(r.id) ? 'checked' : ''}>${icono(r.id)}${esc(r.nombre)}</label>`).join('')}</div>
        <div class="avisos-sumar"><label for="avisosComercio" class="oculto">Comercio</label><input id="avisosComercio" type="text" maxlength="40" placeholder="Ejemplo: Coto" autocomplete="off" enterkeyhint="done"><button type="button" id="avisosSumar" class="boton-secundario">Agregar</button></div>
        <div id="avisosComercios" class="elegidos">${d.comercios.map((c) => `<button type="button" data-comercio-aviso="${esc(c)}" aria-label="Sacar ${esc(c)}">${esc(c)}${icono('cerrar')}</button>`).join('')}</div>
      </div>` : ''}
      ${otros > 0 ? `<p class="perfil-ayuda">Los tenés prendidos en ${otros === 1 ? 'otro dispositivo' : `otros ${otros} dispositivos`}. <button type="button" id="avisosNinguno" class="enlace">Apagar en todos</button></p>` : ''}
      <p class="cuenta-nota">${icono('candado')}<span>Para avisarte guardamos en tu cuenta la dirección que da tu navegador para recibir avisos, lo que elijas acá y qué promos ya te avisamos. Se borra al apagarlos en todos tus dispositivos. El aviso nombra comercios y bancos, y puede verse con la pantalla bloqueada.</span></p>`;
    decir();
    if (escrito && caja.querySelector('#avisosComercio')) caja.querySelector('#avisosComercio').value = escrito;
    if (volver) caja.querySelector(volver)?.focus();
  }

  async function sumarComercio() {
    const campo = caja.querySelector('#avisosComercio');
    const c = comercioValido(campo.value);
    if (!c) { mensaje = 'Escribí el nombre de un comercio.'; return decir(); }
    if (!datos.comercios.includes(c) && datos.comercios.length >= MAX_COMERCIOS) { mensaje = `Podés elegir hasta ${MAX_COMERCIOS} comercios.`; return decir(); }
    if (!datos.comercios.includes(c)) { datos = { ...datos, comercios: [...datos.comercios, c] }; guardarGustos(); }
    campo.value = ''; mensaje = ''; pintar(); caja.querySelector('#avisosComercio').focus();
    const hay = await buscarComercio(c).catch(() => null);
    if (hay !== null && !junto(hay).includes(junto(c))) { mensaje = `Hoy no hay promos de “${c}”. Fijate que esté bien escrito; si aparece una, te avisamos.`; decir(); }
  }

  caja.addEventListener('change', (ev) => {
    const { id, checked } = ev.target;
    if (id === 'avisosAca') return checked ? hacer(prender, 'No se pudieron prender. Revisá tu conexión y probá de nuevo.') : hacer(apagar, 'Se apagaron acá. Falta borrarlos de tu cuenta: se hace solo en el próximo envío.');
    if (!datos) return;
    if (id === 'avisosResumen') datos = { ...datos, resumen: checked };
    else if (id === 'avisosFavoritos') datos = { ...datos, favoritos: checked };
    else if (ev.target.closest('#avisosRubros')) datos = { ...datos, rubros: [...caja.querySelectorAll('#avisosRubros input:checked')].map((x) => x.value) };
    else return;
    mensaje = datos.resumen || datos.favoritos ? '' : 'Con las dos opciones apagadas no te va a llegar nada.';
    guardarGustos(); pintar();
  });
  caja.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'avisosComercio') { ev.preventDefault(); sumarComercio(); } }); // que no cierre la ventana
  caja.addEventListener('click', (ev) => {
    if (ev.target.closest('#avisosSumar')) return sumarComercio();
    if (ev.target.closest('#avisosNinguno')) return hacer(async () => { await borrarTodo(); mensaje = 'Avisos apagados en todos tus dispositivos.'; }, 'No se pudieron apagar en todos. Revisá tu conexión y probá de nuevo.');
    const c = ev.target.closest('[data-comercio-aviso]')?.dataset.comercioAviso;
    if (c && datos) { datos = { ...datos, comercios: datos.comercios.filter((x) => x !== c) }; mensaje = ''; guardarGustos(); pintar(); caja.querySelector('#avisosComercio').focus(); }
  });

  /** Borra todo lo de los avisos de la cuenta, en todos los dispositivos. */
  async function borrarTodo() {
    if (!CLAVE) return;
    clearTimeout(reloj);
    const c = conexion();
    if (c) await c.db.deleteDoc(documento(c));
    datos = null;
    await cortar();
  }

  return {
    abrir() { if (!leido) mensaje = ''; pintar(); if (CLAVE && conexion()) enOrden(leer).then(listo, () => { mensaje = 'No se pudieron leer tus avisos. Revisá tu conexión.'; decir(); }); },
    /** Con la sesión lista: si el navegador cambió la dirección, la actualiza; si sacaron el permiso, la borra. */
    alEntrar: () => enOrden(async () => {
      if (!CLAVE) return;
      const m = marca.ver(); const { uid } = conexion() ?? {};
      if (m && m.uid !== uid) await cortar();
      else if (m && soporte() !== 'si') { await cambiar((d) => (d ? sinDispositivo(d, m.endpoint) : null)); await cortar(); }
      else if (m && Notification.permission === 'granted') {
        const disp = await suscribir();
        if (disp.endpoint !== m.endpoint) { await cambiar((d) => conDispositivo(d, disp, m.endpoint)); marca.poner({ uid, endpoint: disp.endpoint }); }
      }
      if (!caja.closest('[hidden]') && caja.closest('dialog')?.open) await leer();
    }).catch(() => {}).then(listo),
    antesDeSalir: () => enOrden(async () => { if (CLAVE && marca.ver()) await apagar(); }).catch(() => {}).then(() => { mensaje = ''; }),
    /** La sesión se cerró sola (por ejemplo, borraron la cuenta desde otro dispositivo). */
    sinSesion: () => enOrden(async () => { clearTimeout(reloj); datos = null; leido = false; mensaje = ''; if (CLAVE && marca.ver()) await cortar(); prendido = false; }).catch(() => {}).then(pintar),
    borrarTodo: () => enOrden(borrarTodo).finally(pintar),
    /** Al vaciar el perfil. */
    apagarTodo() { if (CLAVE && conexion()) hacer(borrarTodo, 'No se pudieron apagar los avisos. Revisá tu conexión y probá de nuevo.'); },
  };
}
