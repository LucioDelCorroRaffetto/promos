// Cuenta opcional con Google (Firebase). Solo guarda el perfil: bancos, días de compra y de cobro.
// La configuración no está en el repo: se agrega al publicar. Igual viaja al navegador (Firebase la necesita);
// lo que protege los datos es firestore.rules, y la clave solo sirve desde los dominios de la app.
const CONFIG = null; // la completa scripts/construir-web.js al publicar
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
const CON_SESION = 'promos.conSesion'; // para no cargar nada de Google a quien no usa cuenta
const PENDIENTE = 'promos.sinSubir';   // cambios hechos sin conexión

const marca = {
  ver: (k) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } },
  poner: (k, si) => { try { si ? localStorage.setItem(k, '1') : localStorage.removeItem(k); } catch { /* modo privado */ } },
};

const vacio = (p) => !p.bancos.length && !p.compras.length && !p.cobro.length;

/** Al entrar por primera vez en un dispositivo: suma bancos y no pisa los días ya guardados en la cuenta. */
export function unir(local, remoto) {
  return {
    bancos: [...new Set([...remoto.bancos, ...local.bancos])],
    compras: remoto.compras.length ? remoto.compras : local.compras,
    cobro: remoto.cobro.length ? remoto.cobro : local.cobro,
  };
}

/** Qué perfil queda: { perfil, subir }. */
export function resolver(local, remoto, { primeraVez, pendiente }) {
  if (!remoto) return { perfil: local, subir: !vacio(local) };
  if (pendiente && !primeraVez) return { perfil: local, subir: true };
  if (!primeraVez || vacio(local)) return { perfil: remoto, subir: false };
  return { perfil: unir(local, remoto), subir: true };
}

/**
 * @param {{ leer: () => object, aplicar: (perfil: object) => void, validar: (dato: any) => object, avisar: (estado: object) => void, avisos: { alEntrar: Function, antesDeSalir: Function, sinSesion: Function, borrarTodo: Function } }} app
 */
export function crearCuenta({ leer, aplicar, validar, avisar, avisos }) {
  let fb = null; // SDK cargado
  let cargando = null;
  let usuario = null;
  let primeraVez = false;
  let temporizador;

  const estado = (extra = {}) => avisar({ nombre: usuario ? usuario.displayName || usuario.email || 'tu cuenta' : null, ...extra });

  function cargar() {
    cargando ??= (async () => {
      if (!CONFIG) throw new Error('Sin configuración de Firebase');
      const [app, auth, db] = await Promise.all(['app', 'auth', 'firestore-lite'].map((m) => import(`${SDK}${m}.js`)));
      const a = app.initializeApp(CONFIG);
      fb = { auth, db, sesion: auth.getAuth(a), base: db.getFirestore(a) };
      fb.sesion.languageCode = 'es';
      auth.onAuthStateChanged(fb.sesion, alCambiarSesion);
    })().catch((e) => { cargando = null; throw e; });
    return cargando;
  }

  const documento = () => fb.db.doc(fb.base, 'perfiles', usuario.uid);

  async function alCambiarSesion(u) {
    usuario = u;
    marca.poner(CON_SESION, Boolean(u));
    if (!u) { avisos.sinSesion(); return estado(); }
    avisos.alEntrar();
    estado({ mensaje: 'Sincronizando…' });
    try {
      const s = await fb.db.getDoc(documento());
      if (usuario?.uid !== u.uid) return;
      const r = resolver(leer(), s.exists() ? validar(s.data()) : null, { primeraVez, pendiente: marca.ver(PENDIENTE) });
      primeraVez = false;
      aplicar(r.perfil);
      if (r.subir) await subir(); else estado({ mensaje: 'Tu perfil está al día' });
    } catch { estado({ mensaje: 'No se pudo sincronizar. Se reintenta la próxima vez.' }); }
  }

  async function subir() {
    if (!usuario) return;
    const { bancos, compras, cobro } = leer();
    try {
      await fb.db.setDoc(documento(), { bancos, compras, cobro });
      marca.poner(PENDIENTE, false);
      estado({ mensaje: 'Guardado en tu cuenta' });
    } catch { estado({ mensaje: 'Sin conexión: se guarda en tu cuenta la próxima vez' }); }
  }

  const ERRORES = {
    'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permitila y probá de nuevo.',
    'auth/network-request-failed': 'No hay conexión. Probá de nuevo.',
    'auth/unauthorized-domain': 'Esta dirección no está habilitada para iniciar sesión.',
  };
  const CANCELO = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

  async function entrar() {
    try {
      await cargar();
      primeraVez = true;
      await fb.auth.signInWithPopup(fb.sesion, new fb.auth.GoogleAuthProvider());
    } catch (e) {
      primeraVez = false;
      estado({ mensaje: CANCELO.includes(e.code) ? '' : ERRORES[e.code] ?? 'No se pudo entrar. Probá de nuevo.' });
    }
  }

  async function salir() {
    clearTimeout(temporizador);
    if (marca.ver(PENDIENTE)) await subir();
    marca.poner(PENDIENTE, false);
    await avisos.antesDeSalir();
    await fb.auth.signOut(fb.sesion);
  }

  /** Borra el perfil de la base y la cuenta. Google puede pedir que confirmes quién sos. */
  async function borrar() {
    clearTimeout(temporizador);
    try {
      const u = usuario;
      await avisos.borrarTodo();
      await fb.db.deleteDoc(documento());
      try { await fb.auth.deleteUser(u); }
      catch (e) {
        if (e.code !== 'auth/requires-recent-login') throw e;
        await fb.auth.reauthenticateWithPopup(u, new fb.auth.GoogleAuthProvider());
        await fb.auth.deleteUser(u);
      }
      marca.poner(PENDIENTE, false);
      estado({ mensaje: 'Tu cuenta y tu perfil guardado se borraron' });
    } catch { estado({ mensaje: 'No se pudo borrar del todo. Probá de nuevo.' }); }
  }

  return {
    entrar, salir, borrar,
    /** Al abrir el perfil: deja listo el botón (así el navegador no bloquea la ventana). */
    preparar: () => cargar().catch(() => estado({ mensaje: 'No se pudo conectar con Google. Tu perfil se guarda igual en este dispositivo.' })),
    /** Al abrir la app: solo si ya había una sesión en este dispositivo. */
    retomar: () => { if (marca.ver(CON_SESION)) cargar().catch(() => {}); },
    cambio: () => {
      if (!usuario && !marca.ver(CON_SESION)) return;
      marca.poner(PENDIENTE, true);
      clearTimeout(temporizador);
      temporizador = setTimeout(subir, 800);
    },
    conSesion: () => Boolean(usuario),
    /** Para guardar los avisos (avisos.js) con la misma sesión. */
    conexion: () => (usuario && fb ? { db: fb.db, base: fb.base, uid: usuario.uid } : null),
  };
}
