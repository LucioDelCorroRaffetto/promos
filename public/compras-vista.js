// Cómo se ven las compras anotadas: tope que queda, reintegros y formularios. Devuelve HTML; las cuentas están en topes.js.
import { comoDe, esperarHasta, pendientes, porPreguntar, topeDe, topeRestante, topesEnUso } from './topes.js';

const CUANDO = { dia: 'hoy', semana: 'esta semana', mes: 'este mes', vigencia: 'en toda la promo' };
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const VISIBLES = 3;
const RECLAMOS = 'https://www.argentina.gob.ar/economia/inclusion-financiera/como-y-donde-realizar-un-reclamo';
const corta = (iso) => iso.split('-').reverse().slice(0, 2).join('/');
const conDia = (iso) => `${DIAS[new Date(`${iso}T12:00:00Z`).getUTCDay()]} ${corta(iso)}`;

export function crearVista({ esc, icono, plata }) {
  /** "Te quedan $6.000 de tope", con la barra de lo usado. Sirve para la ficha y para la lista. */
  function queda(r, { pct, hasta, compartido, banco }, enLista = false) {
    const nombre = enLista ? 'p' : 'h3';
    if (r.cada === 'compra') return `<${nombre} class="tope-titulo">Hasta <b>${plata(r.monto)}</b> en cada compra</${nombre}><p>El tope vuelve a empezar cada vez que pagás.</p>`;
    const corte = hasta && r.renueva && r.renueva > hasta;
    // Si no se sabe cada cuánto se renueva, no se afirma: puede ser por compra.
    const titulo = r.cada ? (r.queda > 0 ? `Te quedan <b>${plata(r.queda)}</b> de tope` : 'Ya usaste todo el tope') : r.queda > 0 ? `Te quedarían <b>${plata(r.queda)}</b> de tope` : 'Puede que ya hayas usado todo el tope';
    const lineas = [`Usaste ${plata(r.usado)} de ${plata(r.monto)} ${CUANDO[r.cada] ?? 'este mes'}.`,
      corte ? `La promo termina el ${corta(hasta)}, antes de que se renueve.` : r.renueva ? `Se renueva el ${conDia(r.renueva)}.` : '',
      r.queda > 0 && pct ? `Lo completás gastando ${plata(r.queda / pct * 100)} más.` : ''];
    const notas = r.cada && !r.queda ? [] : [r.sinMonto ? `${r.sinMonto === 1 ? 'Hay una compra sin monto' : `Hay ${r.sinMonto} compras sin monto`}: puede quedarte menos.` : '',
      r.cada ? '' : 'El banco no aclara si el tope es por compra, por mes o por toda la promo: lo contamos por mes.',
      r.otros ? `También usaste ${plata(r.otros)} con ${banco} en otros comercios con el mismo tope. Si es compartido, te queda menos.`
        : compartido ? 'El banco avisa que este tope se comparte entre comercios.'
          : enLista ? '' : 'Puede ser compartido con otros comercios: en ese caso te queda menos.'];
    return `<${nombre} class="tope-titulo">${titulo}</${nombre}>
      <span class="barra-tope" aria-hidden="true"><i style="width:${Math.min(100, Math.round(r.usado / r.monto * 100))}%"></i></span>
      <p>${esc(lineas.filter(Boolean).join(' '))}</p>${notas.some(Boolean) ? `<p class="tope-nota">${esc(notas.filter(Boolean).join(' '))}</p>` : ''}`;
  }

  const pasos = (c) => `<ol class="pasos">
      <li>Fijate en el resumen de la tarjeta y en los movimientos de la cuenta: suele figurar como “reintegro”, “bonificación” o “devolución”.</li>
      <li>Revisá que la compra cumpla con el día, el medio de pago, el mínimo y el tope de la promo.</li>
      <li>Reclamale a ${esc(c.banco || 'tu banco')} desde su app o por teléfono, con el ticket, la fecha (${corta(c.fecha)})${c.monto ? `, el monto (${plata(c.monto)})` : ''} y el nombre de la promo. Pedí el número de reclamo.</li>
      <li>Los bancos tienen 10 días hábiles para resolverlo. Si no contestan o no estás de acuerdo, podés ir gratis al Banco Central o a Defensa del Consumidor: <a href="${RECLAMOS}" target="_blank" rel="noopener noreferrer">cómo y dónde reclamar</a>.</li></ol>`;

  /** Los campos de una compra, para anotarla o para corregirla. */
  function campos({ hoy, monto = null, fecha = hoy, como = '', conDescuento, corrige = false, nota = '' }) {
    const opciones = [['', 'No sé'], ['momento', 'Me lo hicieron al pagar'], ['pendiente', corrige ? 'Reintegro pendiente' : 'Me lo devuelven después'],
      ...(corrige ? [['si', 'Ya me lo devolvieron'], ['no', 'El reintegro no me llegó']] : [])];
    return `<label>Monto (opcional)<input name="monto" type="text" inputmode="decimal" autocomplete="off" maxlength="16" placeholder="$ 25.000" value="${monto ? esc(Number(monto).toLocaleString('es-AR')) : ''}"></label>
    <label>Fecha<input name="fecha" type="date" value="${esc(fecha)}" max="${esc(hoy)}" required></label>
    ${conDescuento ? `<label class="entero">¿Cómo es el descuento?<select name="como">${opciones.map(([v, t]) => `<option value="${v}" ${v === como ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}
    ${nota ? `<p class="entero la-use-nota">${esc(nota)}</p>` : ''}
    <p class="error" role="alert" hidden></p>`;
  }

  function estado(c, hoy) {
    const texto = (t, clase = '') => `<small class="reintegro ${clase}">${t}</small>`;
    if (c.ahorro === 0) return texto('Sin descuento: ya habías usado todo el tope');
    if (c.cobro === 'momento') return texto('Descontado al pagar');
    if (c.cobro === 'reintegro') {
      if (c.estado === 'si') return texto(`${icono('tilde')}Te lo devolvieron`, 'bien');
      if (c.estado === 'no') return `${texto('No te llegó el reintegro', 'mal')}<button type="button" class="enlace" data-reclamar="${esc(c.id)}">Cómo reclamar</button>`;
      const hasta = esperarHasta(c);
      return texto(`${icono('reloj')}Reintegro pendiente: ${hoy > hasta ? 'ya debería haber llegado' : `puede tardar hasta el ${corta(hasta)}`}`, 'espera');
    }
    return c.pct ? `<button type="button" class="enlace" data-editar="${esc(c.id)}">¿Te lo devuelven o te lo descontaron?</button>` : '';
  }

  return {
    /** En la ficha de una promo que ya usó. '' si no hay nada para contar. */
    topeFicha(x, compras, hoy) {
      const r = topeRestante({ promo: x.id, tope: topeDe(x), desde: x.desde, banco: x.entidadNombre, comercio: x.comercio }, compras, hoy);
      return r && (r.compras || r.otros) ? `<section class="tope-queda">${queda(r, { pct: x.descuentoPct, hasta: x.hasta, compartido: x.topeCompartido, banco: x.entidadNombre })}</section>` : '';
    },

    /** Lo que queda de cada promo que usó en este período. */
    topes(compras, hoy) {
      const l = topesEnUso(compras, hoy).map((r) => `<li><p class="tope-de"><b>${esc(r.compra.comercio)}</b> ${esc([r.compra.beneficio, r.compra.banco].filter(Boolean).join(' · '))}</p>${queda(r, r.compra, true)}</li>`);
      if (!l.length) return '';
      return `<section class="mis-topes"><h3>Lo que te queda de tope</h3><ul>${l.slice(0, VISIBLES).join('')}</ul>
        ${l.length > VISIBLES ? `<details><summary>Ver ${l.length - VISIBLES === 1 ? 'el otro' : `los otros ${l.length - VISIBLES}`}</summary><ul>${l.slice(VISIBLES).join('')}</ul></details>` : ''}
        <p class="tope-nota">Es según lo que anotaste. Algunos bancos comparten el tope entre varios comercios: en ese caso te queda menos.</p></section>`;
    },

    /** Cuánta plata falta que devuelvan. */
    aDevolver: (compras) => pendientes(compras).reduce((t, c) => t + (c.ahorro ?? 0), 0),

    fila(c, hoy, abierta) {
      const que = abierta?.id === c.id ? abierta.que : '';
      return `<li><span><b>${esc(c.comercio)}</b><small>${esc([corta(c.fecha), c.beneficio, c.banco].filter(Boolean).join(' · '))}</small>${estado(c, hoy)}</span>
      <span class="montos">${c.ahorro ? `<b>−${plata(c.ahorro)}</b>` : ''}${c.monto ? `<small>de ${plata(c.monto)}</small>` : ''}</span>
      <button type="button" class="quitar" data-editar="${esc(c.id)}" aria-expanded="${que === 'editar'}" aria-label="Editar la compra en ${esc(c.comercio)}">${icono('lapiz')}</button>
      ${que === 'editar' ? `<form class="la-use" data-compra="${esc(c.id)}">${campos({ hoy, monto: c.monto, fecha: c.fecha, como: comoDe(c), conDescuento: Boolean(c.pct), corrige: true })}
        <button type="submit" class="boton-principal">Guardar cambios</button><button type="button" class="enlace peligro entero" data-quitar="${esc(c.id)}">Borrar esta compra</button></form>` : ''}
      ${que === 'reclamar' ? `<div class="reclamo">${pasos(c)}<button type="button" class="boton-secundario" data-llego="${esc(c.id)}">Ya me llegó</button></div>` : ''}</li>`;
    },

    /** Formulario corto dentro de la ficha: con tocar Guardar alcanza. */
    formulario(x, hoy) {
      const nota = x.cobro !== 'reintegro' ? '' : `Según las condiciones es un reintegro${x.plazo ? ` y ${x.plazo === 1 ? 'llega en el día' : `puede tardar unos ${x.plazo} días`}` : ': la mayoría llega en hasta 30 días'}. Después te preguntamos si llegó.`;
      return `<form class="la-use" id="laUse"><h3>¿Cuánto gastaste?</h3>${campos({ hoy, conDescuento: x.descuentoPct > 0, como: x.cobro === 'reintegro' ? 'pendiente' : x.cobro ?? '', nota })}
        <button type="submit" class="boton-principal">Guardar compra</button></form>`;
    },

    /** La pregunta al abrir la app, de a una compra. Si contestó que no llegó, los pasos para reclamar. */
    pregunta(compras, hoy, reclamando) {
      const c = compras.find((x) => x.id === reclamando);
      if (c) return `<h2 tabindex="-1">Cómo reclamar el reintegro</h2>${pasos(c)}<div class="respuestas"><button type="button" class="boton-secundario" data-entendido>Entendido</button></div>
        <p class="tope-nota">Queda en Guardadas → Mis compras por si lo necesitás de nuevo.</p>`;
      const [p, ...mas] = porPreguntar(compras, hoy);
      if (!p) return '';
      return `<h2 tabindex="-1">¿Te devolvieron la plata?</h2><p>${esc(`${p.comercio} con ${p.banco}, el ${corta(p.fecha)}.`)} ${p.ahorro ? `Te tenían que devolver <b>${plata(p.ahorro)}</b>.` : ''}</p>
        <div class="respuestas" data-compra="${esc(p.id)}"><button type="button" class="boton-principal" data-respuesta="si">Sí</button><button type="button" class="boton-secundario" data-respuesta="todavia">Todavía no</button><button type="button" class="boton-secundario" data-respuesta="no">No me llegó</button></div>
        ${mas.length ? `<p class="tope-nota">${mas.length === 1 ? 'Después hay una más.' : `Después hay ${mas.length} más.`}</p>` : ''}`;
    },
  };
}
