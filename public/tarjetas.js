// "Tus tarjetas", en Mi perfil: qué tenés de cada banco. Es opcional y queda solo en este dispositivo
// (no va a la cuenta: ver cuenta.js). Nunca se piden números. Cómo se usa: src/tarjetas.js.
const TIPOS = [['debito', 'Débito'], ['credito', 'Crédito']];
const MARCAS = [['visa', 'Visa'], ['mastercard', 'Mastercard'], ['amex', 'Amex'], ['cabal', 'Cabal']];
const ID = /^[a-z0-9]{2,30}$/;
const deLista = (v, lista) => lista.map(([id]) => id).filter((id) => Array.isArray(v) && v.includes(id));

/**
 * Lo guardado, limpio: { bancos: { galicia: { tipos: ['credito'], marcas: ['visa'], segmentos: [] } }, cobra: ['galicia'], jubilado: false }.
 * Lo que falta es "no contestó". Contestó que no: segmentos [] (ninguno), cobra [] (en otro lado), jubilado false.
 */
export function validarTarjetas(d) {
  const r = { bancos: {} };
  for (const [id, x] of Object.entries(d?.bancos ?? {}).slice(0, 80)) {
    if (!ID.test(id)) continue;
    const tipos = deLista(x?.tipos, TIPOS);
    const marcas = tipos.includes('credito') ? deLista(x.marcas, MARCAS) : [];
    const segmentos = Array.isArray(x?.segmentos) ? x.segmentos.filter((s) => typeof s === 'string' && /^[\p{L} ]{2,20}$/u.test(s)).slice(0, 6) : null;
    if (tipos.length || segmentos) r.bancos[id] = { ...(tipos.length ? { tipos } : {}), ...(marcas.length ? { marcas } : {}), ...(segmentos ? { segmentos } : {}) };
  }
  if (Array.isArray(d?.cobra)) r.cobra = d.cobra.filter((x) => typeof x === 'string' && ID.test(x)).slice(0, 80);
  if (typeof d?.jubilado === 'boolean') r.jubilado = d.jubilado;
  return r;
}

export const hayDetalle = (t) => Boolean(Object.keys(t.bancos).length || t.cobra || t.jubilado !== undefined);

/** Sin lo de los bancos que ya no tenés. Si cobrabas en uno que sacaste, vuelve a "no contestó". */
export function soloDeBancos(t, bancos) {
  const tiene = new Set(bancos);
  const { cobra, ...resto } = t;
  const quedan = cobra?.filter((x) => tiene.has(x));
  return { ...resto, bancos: Object.fromEntries(Object.entries(t.bancos).filter(([id]) => tiene.has(id))), ...(cobra && (quedan.length || !cobra.length) ? { cobra: quedan } : {}) };
}

/** "Galicia: crédito Visa, Eminent · BBVA: débito" */
export function resumenTarjetas(t, entidades) {
  const nombre = (lista, ids = []) => lista.filter(([id]) => ids.includes(id)).map(([, n]) => n);
  return entidades.filter((e) => t.bancos[e.id]).map((e) => {
    const { tipos, marcas, segmentos } = t.bancos[e.id];
    const partes = nombre(TIPOS, tipos).map((n) => (n === 'Crédito' ? ['crédito', ...nombre(MARCAS, marcas)].join(' ') : 'débito'));
    return [...partes, ...(segmentos ?? [])].join(', ') && `${e.nombre}: ${[...partes, ...(segmentos ?? [])].join(', ')}`;
  }).filter(Boolean).join(' · ');
}

/** @param {{ caja: HTMLElement, esc: Function, cambio: (t: object) => void }} op */
export function crearTarjetas({ caja, esc, cambio }) {
  const lista = caja.querySelector('[data-lista]'); const resumen = caja.querySelector('small');
  const SIN_NADA = resumen.textContent;
  let bancos = [];
  const chip = (campo, valor, texto, si) => `<label class="chip opcion"><input type="checkbox" data-campo="${campo}" value="${esc(valor)}" ${si ? 'checked' : ''}>${esc(texto)}</label>`;
  const chips = (campo, opciones, elegidos, nombre, oculto = false) => `<div class="gustos" role="group" aria-label="${esc(nombre)}" data-fila="${campo}" ${oculto ? 'hidden' : ''}>${opciones.map(([v, t]) => chip(campo, v, t, elegidos?.includes(v))).join('')}</div>`;

  function pintar(misBancos, t) {
    bancos = misBancos.filter((e) => e.tipo === 'banco'); // las billeteras no tienen crédito ni débito
    caja.hidden = !bancos.length;
    resumen.textContent = resumenTarjetas(t, bancos) || SIN_NADA;
    lista.innerHTML = bancos.map((e) => {
      const x = t.bancos[e.id] ?? {};
      return `<fieldset class="grupo" data-de="${esc(e.id)}"><legend>${esc(e.nombre)}</legend>
        ${chips('tipos', TIPOS, x.tipos, `Qué tenés de ${e.nombre}`)}
        ${chips('marcas', MARCAS, x.marcas, `Tu tarjeta de crédito de ${e.nombre}`, !x.tipos?.includes('credito'))}
        ${e.segmentos ? `<p>¿Tenés alguno de estos?</p>${chips('segmentos', [...e.segmentos.map((s) => [s, s]), ['', 'Ninguno']], x.segmentos && (x.segmentos.length ? x.segmentos : ['']), `Segmento de ${e.nombre}`)}` : ''}</fieldset>`;
    }).join('') + `<fieldset class="grupo"><legend>¿Dónde cobrás el sueldo o la jubilación?</legend>
        ${chips('cobra', [...bancos.map((e) => [e.id, e.nombre]), ['', 'En otro lado']], t.cobra && (t.cobra.length ? t.cobra : ['']), 'Dónde cobrás')}</fieldset>
      <fieldset class="grupo"><legend>¿Sos jubilado o pensionado?</legend>
        ${chips('jubilado', [['si', 'Sí'], ['no', 'No']], t.jubilado === undefined ? [] : [t.jubilado ? 'si' : 'no'], 'Jubilado o pensionado')}</fieldset>`;
  }

  const marcados = (donde, campo) => [...donde.querySelectorAll(`[data-campo="${campo}"]:checked`)].map((x) => x.value);
  const conNinguno = (v) => (v.length ? v.filter(Boolean) : undefined); // '' es "Ninguno" o "En otro lado"
  lista.addEventListener('change', ({ target }) => {
    // "Ninguno", "En otro lado", y "Sí" o "No" no van con los demás.
    if (target.checked && ['segmentos', 'cobra', 'jubilado'].includes(target.dataset.campo)) {
      for (const x of target.closest('.gustos').querySelectorAll('input')) if (x !== target && (!target.value || !x.value || target.dataset.campo === 'jubilado')) x.checked = false;
    }
    const nuevo = { bancos: {}, cobra: conNinguno(marcados(lista, 'cobra')) };
    for (const f of lista.querySelectorAll('[data-de]')) {
      const tipos = marcados(f, 'tipos'); const marcas = f.querySelector('[data-fila="marcas"]');
      marcas.hidden = !tipos.includes('credito');
      if (marcas.hidden) for (const x of marcas.querySelectorAll('input')) x.checked = false;
      nuevo.bancos[f.dataset.de] = { tipos, marcas: marcados(f, 'marcas'), segmentos: conNinguno(marcados(f, 'segmentos')) };
    }
    const j = marcados(lista, 'jubilado')[0];
    if (j) nuevo.jubilado = j === 'si';
    const datos = validarTarjetas(nuevo);
    resumen.textContent = resumenTarjetas(datos, bancos) || SIN_NADA;
    cambio(datos);
  });

  return { pintar, abrir() { caja.open = true; caja.scrollIntoView({ block: 'start' }); } };
}
