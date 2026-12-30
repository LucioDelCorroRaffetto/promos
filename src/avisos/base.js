// Lee y escribe las suscripciones en Firestore por REST, desde GitHub Actions y sin ninguna clave guardada:
// GitHub certifica qué repo y qué rama está corriendo, y Google lo cambia por un permiso de una hora.
const SERVICIO = 'https://firestore.googleapis.com/v1';

const deValor = (v) => ('mapValue' in v ? deCampos(v.mapValue.fields) : 'arrayValue' in v ? (v.arrayValue.values ?? []).map(deValor) : 'integerValue' in v ? Number(v.integerValue) : Object.values(v)[0]);
export const deCampos = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, deValor(v)]));
const aValor = (x) => (Array.isArray(x) ? { arrayValue: { values: x.map(aValor) } } : typeof x === 'boolean' ? { booleanValue: x } : typeof x === 'object' ? { mapValue: { fields: aCampos(x) } } : { stringValue: String(x) });
export const aCampos = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, aValor(v)]));

/** Los errores llevan solo el número: la respuesta de Google puede nombrar a una persona, y los logs son públicos. */
async function json(que, r) {
  if (!r.ok) {
    const motivo = await r.json().then((e) => e?.error?.status, () => null);
    throw Object.assign(new Error(`${que}: error ${r.status}`), { estado: r.status, motivo });
  }
  return r.json();
}

/** Permiso temporal de Google a cambio de la identidad de esta corrida. `proveedor`: projects/…/providers/… */
export async function pedirPermiso({ proveedor, env = process.env, pedir = fetch }) {
  if (!/^projects\/\d+\/locations\/global\/workloadIdentityPools\/[\w-]+\/providers\/[\w-]+$/.test(proveedor ?? '')) throw new Error('GCP_PROVEEDOR mal escrito');
  const audiencia = `//iam.googleapis.com/${proveedor}`;
  if (!env.ACTIONS_ID_TOKEN_REQUEST_URL) throw new Error('Solo funciona dentro de GitHub Actions, con id-token: write');
  const { value } = await json('Identidad de GitHub', await pedir(`${env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${encodeURIComponent(audiencia)}`, { headers: { authorization: `bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } }));
  const { access_token } = await json('Permiso de Google', await pedir('https://sts.googleapis.com/v1/token', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      audience: audiencia, scope: 'https://www.googleapis.com/auth/datastore', subjectToken: value,
      grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
      requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token', subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
    }),
  }));
  return access_token;
}

export function abrirBase({ proyecto, permiso, pedir = fetch }) {
  const raiz = `projects/${proyecto}/databases/(default)/documents`;
  const llamar = async (que, ruta, cuerpo) => json(que, await pedir(`${SERVICIO}/${ruta}`, {
    method: cuerpo ? 'POST' : 'GET', signal: AbortSignal.timeout(30_000),
    headers: { authorization: `Bearer ${permiso}`, ...(cuerpo ? { 'content-type': 'application/json' } : {}) }, ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
  }));
  /** true si se guardó; false si otro lo cambió o lo borró mientras tanto. */
  const escribir = async (que, w) => {
    try { await llamar(que, `${raiz}:commit`, { writes: [w] }); return true; }
    catch (e) { if (['FAILED_PRECONDITION', 'NOT_FOUND', 'ABORTED'].includes(e.motivo)) return false; throw e; }
  };
  const corto = (nombre) => nombre.slice(nombre.lastIndexOf('/') + 1);
  return {
    async suscripciones() {
      const todas = []; let pagina = '';
      do {
        const r = await llamar('Leer avisos', `${raiz}/avisos?pageSize=300${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`);
        for (const d of r.documents ?? []) todas.push({ uid: corto(d.name), datos: deCampos(d.fields), version: d.updateTime });
        pagina = r.nextPageToken;
      } while (pagina);
      return todas;
    },
    async perfiles(uids) {
      const m = new Map();
      for (let i = 0; i < uids.length; i += 100) {
        const r = await llamar('Leer perfiles', `${raiz}:batchGet`, { documents: uids.slice(i, i + 100).map((u) => `${raiz}/perfiles/${u}`), mask: { fieldPaths: ['bancos'] } });
        for (const { found } of r) if (found) m.set(corto(found.name), deCampos(found.fields));
      }
      return m;
    },
    /** Cambia solo los campos dados, y solo si nadie tocó el documento desde que se leyó. */
    guardar: (uid, version, campos) => escribir('Guardar avisos', { update: { name: `${raiz}/avisos/${uid}`, fields: aCampos(campos) }, updateMask: { fieldPaths: Object.keys(campos) }, currentDocument: { updateTime: version } }),
    borrar: (uid, version) => escribir('Borrar avisos', { delete: `${raiz}/avisos/${uid}`, currentDocument: { updateTime: version } }),
    leer: async (uid) => {
      const [{ found }] = await llamar('Leer avisos', `${raiz}:batchGet`, { documents: [`${raiz}/avisos/${uid}`] });
      return found ? { uid, datos: deCampos(found.fields), version: found.updateTime } : null;
    },
  };
}
