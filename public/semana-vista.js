// Dibuja "Mi semana" en la portada: la tira de 7 días y una ficha por compra habitual.
// Los cálculos están en src/semana.js. Los montos quedan solo en este dispositivo.
import { leerMontoGasto } from './historial.js';

const CLAVE = 'promos.montos';
const LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const dia = (iso) => (new Date(`${iso}T12:00:00Z`).getUTCDay() || 7) - 1;
const MINIMO = 1000; const MAXIMO = 10_000_000;

/** Lo guardado puede estar roto o tocado: solo montos razonables. */
export function validarMontos(d) {
  return Object.fromEntries(Object.entries(d && typeof d === 'object' && !Array.isArray(d) ? d : {}).filter(([k, v]) => /^[a-z]{2,30}$/.test(k) && Number.isFinite(v) && v >= MINIMO && v <= MAXIMO).slice(0, 10));
}

/**
 * @param {{calcular: (montos: Record<string, number>) => any, leer: Function, guardar: Function, esc: Function, icono: Function, sello: Function,
 *   avisos: Function, tope: Function, registrar: (promo: any) => void, avisar: (t: string) => void, verDia: Function, verCompra: Function, fecha: () => string}} op
 */
export function crearSemana(op) {
  const { esc, icono } = op;
  let montos = validarMontos(op.leer(CLAVE));
  let r = null; let pedido = 0;
  const plata = (n) => `$${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;
  const fechaCorta = (iso) => iso.split('-').reverse().slice(0, 2).join('/');
  const indice = (iso) => r.dias.findIndex((d) => d.fecha === iso);
  const cuando = (iso) => (['Hoy', 'Mañana'][indice(iso)] ? `${['Hoy', 'Mañana'][indice(iso)]}, ${LARGOS[dia(iso)]}` : `${LARGOS[dia(iso)][0].toUpperCase()}${LARGOS[dia(iso)].slice(1)} ${fechaCorta(iso)}`);

  const textoTope = (o) => (o.tope === 'tiene' ? op.tope(o.promo) : o.tope === 'sin' ? 'Sin tope' : 'El banco no informa el tope');
  function textoOtros(o) {
    if (o.otrosDias.length >= 6) return 'Vale toda la semana';
    return o.otrosDias.length ? `También ${o.otrosDias.map((f) => CORTOS[dia(f)].toLowerCase()).join(', ')}` : '';
  }
  function opcion(o, rotulo = '') {
    op.registrar(o.promo);
    const x = o.promo;
    const notas = `${o.condicion && !x.requisitos?.some((q) => q.texto === o.condicion) ? `<span class="pide">${esc(o.condicion)}</span>` : ''}${o.cerrado ? '<span class="vence">Feriado: puede estar cerrado</span>' : ''}`;
    return `<button type="button" class="semana-opcion ${rotulo ? 'segunda' : ''}" data-ficha="${esc(x.id)}">
      ${rotulo ? `<span class="semana-rotulo">${esc(rotulo)}</span>` : ''}<b class="semana-cuando">${esc(cuando(o.fecha))}</b>
      <span class="semana-que"><b>${x.descuentoPct === 100 ? 'Gratis' : `${x.descuentoPct}% off`}</b> en ${esc(x.comercio)}</span>
      ${op.sello(x.entidad, x.entidadNombre)}
      <span class="pie">${o.tope === 'noInforma' ? 'Hasta' : 'Ahorrás'} <b>${plata(o.ahorro)}</b>${o.tope === 'noInforma' ? ' de ahorro' : ''} · ${esc(textoTope(o))}</span>
      ${textoOtros(o) ? `<span class="pie">${esc(textoOtros(o))}</span>` : ''}
      ${op.avisos(x)}${notas ? `<span class="avisos">${notas}</span>` : ''}</button>`;
  }
  function cuerpo(c) {
    if (c.mejor) return opcion(c.mejor) + (c.segunda ? opcion(c.segunda, c.segunda.condicion ? 'Si cumplís la condición' : 'Segunda opción') : '<p class="semana-nada">No hay otra opción esta semana.</p>');
    if (c.segunda) return `<p class="semana-nada">No encontré ninguna que valga para todos.</p>${opcion(c.segunda, 'Si cumplís la condición')}`;
    return `<p class="semana-nada">No encontré descuentos ${r.conBancos ? 'con tus bancos ' : ''}para esta semana.</p>${c.ajena ? opcion(c.ajena, 'Con un banco que no marcaste') : ''}`;
  }
  const nombres = (d) => d.compras.map((id) => r.compras.find((c) => c.id === id).nombre).join(' y ');
  const tira = () => r.dias.map((d, i) => `<button type="button" class="semana-dia ${d.fecha === op.fecha() ? 'activo' : ''}" data-semana-dia="${d.fecha}" aria-pressed="${d.fecha === op.fecha()}"
      aria-label="${esc(`${LARGOS[d.dia - 1]} ${fechaCorta(d.fecha)}${d.feriado ? `, feriado: ${d.feriado}` : ''}${d.compras.length ? `. Conviene para ${nombres(d)}` : ''}. Ver las promos`)}"${d.feriado ? ` title="${esc(d.feriado)}"` : ''}>
      <span>${i === 0 ? 'Hoy' : CORTOS[d.dia - 1]}</span><b>${Number(d.fecha.slice(8))}</b><span class="semana-iconos">${d.compras.map((id) => icono(id)).join('')}</span>${d.feriado ? '<small>Feriado</small>' : ''}</button>`).join('');

  const caja = () => document.getElementById('semana');
  function pintarTira() { const t = caja()?.querySelector('.semana-dias'); if (t) t.innerHTML = tira(); }

  async function pintar() {
    const n = ++pedido;
    try { const nuevo = await op.calcular(montos); if (n !== pedido || !caja()) return; r = nuevo; } catch { if (n === pedido) caja()?.remove(); return; }
    caja().innerHTML = `<header><h2>Mi semana</h2></header>
      <p class="semana-ayuda">${r.conBancos ? 'Qué día te conviene cada compra. Cambiá el monto por el tuyo.' : 'Lo mejor en general, con cualquier banco. <button type="button" class="enlace" data-semana-bancos>Elegí los tuyos</button> y te digo qué te conviene a vos.'}</p>
      <div class="semana-dias" role="group" aria-label="Próximos 7 días">${tira()}</div>
      <div class="semana-compras">${r.compras.map((c) => `<article class="semana-compra" data-compra="${c.id}">
        <button type="button" class="semana-titulo" data-semana-compra="${c.id}" aria-label="Ver las promos de ${esc(c.nombre)}">${icono(c.id)}<h3>${esc(c.nombre)}</h3><span>Ver promos</span>${icono('derecha')}</button>
        <label class="semana-monto"><span>Voy a gastar $</span><input type="text" inputmode="numeric" autocomplete="off" maxlength="12" value="${c.monto.toLocaleString('es-AR')}" data-semana-monto="${c.id}"></label>
        <div class="semana-cuerpo" aria-live="polite">${cuerpo(c)}</div></article>`).join('')}</div>`;
  }

  async function cambiarMonto(input) {
    const id = input.dataset.semanaMonto; const actual = r.compras.find((c) => c.id === id);
    const monto = leerMontoGasto(input.value);
    if (monto === null || monto < MINIMO || monto > MAXIMO) { input.value = actual.monto.toLocaleString('es-AR'); op.avisar('Escribí un monto entre $1.000 y $10.000.000'); return; }
    montos = { ...montos, [id]: Math.round(monto) };
    input.value = montos[id].toLocaleString('es-AR');
    if (!op.guardar(CLAVE, montos)) op.avisar('Tu navegador no deja guardar: se pierde al cerrar');
    const n = ++pedido;
    try { const nuevo = await op.calcular(montos); if (n !== pedido || !caja()) return; r = nuevo; } catch { op.avisar('No se pudo calcular'); return; }
    // Solo cambia el resultado: el campo queda como está y no se pierde el foco.
    for (const c of r.compras) { const li = caja().querySelector(`[data-compra="${c.id}"] .semana-cuerpo`); if (li && c.id === id) li.innerHTML = cuerpo(c); }
    pintarTira();
  }

  document.addEventListener('change', (ev) => { if (ev.target.matches?.('[data-semana-monto]')) cambiarMonto(ev.target); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches?.('[data-semana-monto]')) ev.target.blur(); });
  document.addEventListener('click', (ev) => {
    const d = ev.target.closest('[data-semana-dia]')?.dataset.semanaDia;
    if (d) return op.verDia(d);
    const id = ev.target.closest('[data-semana-compra]')?.dataset.semanaCompra;
    if (id) { const c = r.compras.find((x) => x.id === id); return op.verCompra(id, (c.mejor ?? c.segunda)?.fecha ?? r.hoy); }
    if (ev.target.closest('[data-semana-bancos]')) op.elegirBancos();
  });
  return { pintar, olvidar() { montos = {}; } };
}
