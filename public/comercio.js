// Página de un comercio: todas sus promos juntas. Los datos ya vienen ordenados de src/comercio.js; acá solo se dibujan.
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MEDIOS = { visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex', cabal: 'Cabal', maestro: 'Maestro', credito: 'crédito', debito: 'débito', prepaga: 'prepaga', 'qr-modo': 'QR de MODO', modo: 'MODO', qr: 'QR', 'qr-mercadopago': 'QR de Mercado Pago', nfc: 'sin contacto', 'google-pay': 'Google Pay', 'apple-pay': 'Apple Pay', 'cuenta-dni': 'Cuenta DNI', 'bna+': 'BNA+', buepp: 'Buepp', 'app-ciudad': 'app Ciudad', 'dinero-en-cuenta': 'dinero en cuenta', cupon: 'cupón' };
const DONDE = { online: 'Online', local: 'En sucursal', ambos: 'Online y en sucursal' };
const BANCOS_A_LA_VISTA = 6;
const PROMOS_A_LA_VISTA = 3;
const MAYORIA_A_LA_VISTA = 2; // no se pliega para esconder una o dos
// "25% de ahorro", "Hasta 12 cuotas sin interés": repite lo que ya dice el número grande.
const REPITE = /^(?:hasta )?(?:\d+\s?% (?:de )?(?:ahorro|reintegro|descuento|off|dto\.?)|\d+ cuotas sin inter[eé]s)\s*(?:\.?$|·\s*)/i;

export function crearComercio(d) {
  const { raiz, esc, icono } = d;
  let clave = ''; let pagina = null; let pedido = 0; let porId = new Map();
  const abiertos = new Set(); // lo que se desplegó, para no perderlo al volver a dibujar

  const cuantas = (n) => `${n.toLocaleString('es-AR')} ${n === 1 ? 'promo' : 'promos'}`;
  const nombreDia = (f) => { const n = Math.round((Date.parse(f) - Date.parse(d.hoy())) / 86_400_000); const dia = DIAS[(new Date(`${f}T12:00:00Z`).getUTCDay() || 7) - 1]; return n === 0 ? `Hoy ${dia}` : n === 1 ? `Mañana ${dia}` : d.mayuscula(dia); };
  const bancoDe = (x) => (x.soloBancos && x.entidad === 'modo' ? `${x.entidadNombre}, ${x.soloBancos}` : x.entidadNombre);

  function renglon(id, conDias) {
    const x = porId.get(id);
    const medios = (x.medios ?? []).map((m) => MEDIOS[m]).filter(Boolean).join(', ');
    const vence = d.textoVence(x);
    const titulo = d.mayuscula(String(x.titulo ?? '').trim().replace(REPITE, ''));
    const vigencia = !x.hasta ? 'Sin fecha de fin' : x.desde && x.desde > d.hoy() ? `Del ${d.fechaCorta(x.desde)} al ${d.fechaCorta(x.hasta)}` : `Hasta el ${d.fechaCorta(x.hasta)}`;
    const datos = [conDias ? d.textoDias(x) : '', d.textoTope(x), vence ? '' : vigencia].filter(Boolean).join(' · ');
    const conModo = x.entidad === 'modo' && x.grupo !== 'modo';
    const pide = [conModo ? 'Pagando con MODO' : x.soloBancos ? d.mayuscula(x.soloBancos) : '', ...(x.requisitos ?? []).filter((r) => !(x.dondeVale && ['online', 'local'].includes(r.tipo))).map(d.textoCorto), x.falta && !x.requisitos?.some((r) => d.textoCorto(r) === x.falta) ? x.falta : '', x.aclara].filter(Boolean);
    return `<li><button type="button" class="promo-fila" data-ficha="${esc(id)}">
      <span class="promo-pct">${esc(d.beneficio(x))}${d.detalleBeneficio(x) ? ` <small>${esc(d.detalleBeneficio(x))}</small>` : ''}</span>
      <span class="promo-info">${x.sucursal ? `<b>${esc(x.sucursal)}</b>` : ''}${titulo ? `<span class="promo-titulo">${esc(titulo)}</span>` : ''}
        <span>${esc(datos)}</span>${medios ? `<span class="promo-medios">${esc(d.mayuscula(medios))}</span>` : ''}
        ${x.dondeVale || vence || pide.length ? `<span class="avisos">${x.dondeVale ? `<span class="canal">${esc(DONDE[x.dondeVale])}</span>` : ''}${vence ? `<span class="vence">${icono('reloj')}${esc(vence)}</span>` : ''}${pide.map((t) => `<span class="pide">${esc(t)}</span>`).join('')}</span>` : ''}</span>
      ${icono('derecha')}</button></li>`;
  }

  /** Un <details> que recuerda si estaba abierto. */
  const plegado = (id, titulo, cuerpo, clase = 'mas-promos') => `<details class="${clase}" data-plegado="${esc(id)}" ${abiertos.has(id) ? 'open' : ''}><summary>${titulo}${icono('derecha')}</summary>${cuerpo}</details>`;

  function grupo(g, seccion, conDias) {
    const corte = g.promos.length > PROMOS_A_LA_VISTA + MAYORIA_A_LA_VISTA - 1 ? PROMOS_A_LA_VISTA : g.promos.length;
    const filas = (l) => `<ul>${l.map((id) => renglon(id, conDias)).join('')}</ul>`;
    return `<article class="banco-grupo ${g.ajeno ? 'ajeno' : ''}"><header><h3>${d.sello(g.id, g.nombre)}</h3>${g.tuyo ? `<span class="lo-tenes">${icono('tilde')}Lo tenés</span>` : ''}</header>
      ${filas(g.promos.slice(0, corte))}${corte < g.promos.length ? plegado(`${seccion}|${g.id}`, `<span>Otras ${g.promos.length - corte} de ${esc(g.nombre)}</span>`, filas(g.promos.slice(corte))) : ''}</article>`;
  }

  /** Los bancos de una sección: los tuyos a la vista y los demás plegados. Sin bancos elegidos, los mejores primero. */
  function grupos(lista, seccion, conDias = false) {
    if (!lista.length) return '';
    const dibujar = (l) => `<div class="banco-grupos">${l.map((g) => grupo(g, seccion, conDias)).join('')}</div>`;
    const propios = lista.filter((g) => !g.ajeno);
    let vista = d.conBancos() && propios.length ? propios : lista;
    if (vista.length > BANCOS_A_LA_VISTA + MAYORIA_A_LA_VISTA) vista = vista.slice(0, BANCOS_A_LA_VISTA);
    const resto = lista.filter((g) => !vista.includes(g));
    const n = resto.length;
    return dibujar(vista) + (n ? plegado(`${seccion}|resto`, `<span>${resto.every((g) => g.ajeno) && vista.some((g) => !g.ajeno) ? (n === 1 ? 'Con un banco que no tenés' : `Con ${n} bancos que no tenés`) : `Ver ${n} ${n === 1 ? 'banco más' : 'bancos más'}`}</span>`, dibujar(resto), 'mas-promos otros-bancos') : '');
  }

  function destacado(p) {
    const cuota = p.cuotas[0]?.promos.map((id) => porId.get(id)).find((x) => x.estado.hoy);
    const x = p.mejorHoy ? porId.get(p.mejorHoy.id) : null;
    if (!x) {
      const prox = p.semana.find((s) => s.fecha === p.proximo);
      const mejor = prox && porId.get(prox.mejor.id);
      return `<div class="comercio-mejor sin-hoy"><p><b>Hoy no hay descuentos en ${esc(p.nombre)}</b></p><p>${mejor
        ? `El próximo es ${esc(nombreDia(prox.fecha).toLowerCase())}: ${esc(d.beneficio(mejor))} con ${esc(bancoDe(mejor))}${prox.mejor.ajeno && d.conBancos() ? ', que no tenés' : ''}.`
        : cuota ? `Sí podés pagar en ${cuota.cuotas} cuotas sin interés con ${esc(bancoDe(cuota))}${cuota.loTengo === false ? ', que no tenés' : ''}.` : 'Tampoco en los próximos días.'}</p></div>`;
    }
    const titulo = p.mejorHoy.ajeno ? 'Hoy no hay descuento con tus bancos. El mejor con otro' : d.conBancos() && p.mejorHoy.tuyo ? 'Lo mejor para vos hoy' : 'Lo mejor de hoy';
    const pide = (x.requisitos ?? []).map(d.textoCorto);
    return `<button type="button" class="comercio-mejor" data-ficha="${esc(x.id)}"><span class="comercio-mejor-titulo">${titulo}</span>
      <span class="precio grande">${esc(d.beneficio(x))} <small>${esc(d.detalleBeneficio(x))}</small></span>
      <span>${d.sello(x.entidad, x.entidadNombre)}${x.soloBancos ? ` ${esc(x.soloBancos)}` : ''}</span>
      <span class="comercio-mejor-pie">${esc([d.textoTope(x), ...pide].filter(Boolean).join(' · '))}</span>
      ${p.mejorHoy.hayCondicionado ? '<small>Hay uno más alto, pero pide algo especial: está más abajo.</small>' : ''}</button>`;
  }

  function dia(s) {
    const x = s.mejor && porId.get(s.mejor.id);
    const titulo = `<span class="dia-nombre"><b>${esc(nombreDia(s.fecha))}</b> ${d.fechaCorta(s.fecha)}</span><span class="dia-mejor">${x ? `${esc(d.beneficio(x))} <small>${esc(bancoDe(x))}${s.mejor.ajeno && d.conBancos() ? ' (no lo tenés)' : ''}</small>` : '<small>Sin descuentos</small>'}</span>`;
    if (!x) return `<div class="dia vacia">${titulo}</div>`;
    const fijas = s.total - s.grupos.reduce((n, g) => n + g.promos.length, 0);
    const cuerpo = grupos(s.grupos, s.fecha) + (fijas ? `<p class="nota-ficha">${s.grupos.length ? 'Además, vale' : 'Vale'}${fijas === 1 ? ' la promo' : `n las ${fijas} promos`} de todos los días que ${fijas === 1 ? 'está' : 'están'} en “Hoy”.</p>` : '');
    return plegado(`dia|${s.fecha}`, titulo, `<div class="dia-cuerpo">${cuerpo}</div>`, 'dia');
  }

  const volver = `<button type="button" class="enlace comercio-volver" data-volver>${icono('derecha')}Volver</button>`;
  function dibujar() {
    const p = pagina;
    if (!p) {
      raiz.innerHTML = `${volver}<ul class="grilla">${d.vacio('No hay promos vigentes de este comercio', 'Puede que hayan vencido. Buscalo por su nombre para ver si hay algo parecido.')}</ul>`;
      return;
    }
    porId = new Map(p.promos.map((x) => [x.id, x]));
    for (const x of p.promos) d.registrar(x);
    const n = (gs) => gs.reduce((t, g) => t + g.promos.length, 0);
    const haySemana = p.semana.some((s) => s.total);
    const secciones = [['Hoy', p.hoy.length, n(p.hoy)], ['Semana', haySemana, 0], ['Cuotas', p.cuotas.length, n(p.cuotas)]].filter((s) => s[1]);
    const nombres = { Hoy: 'Hoy', Semana: 'Esta semana', Cuotas: 'Cuotas' };
    raiz.innerHTML = `${volver}
      <header class="comercio-cabeza">${d.tapa(p.nombre, p.rubro, '', p.logo)}<div><h2 tabindex="-1">${esc(p.nombre)}</h2>
        <p>${esc([p.rubro === 'otros' ? '' : d.nombreRubro(p.rubro), `${cuantas(p.total)} vigente${p.total === 1 ? '' : 's'}`].filter(Boolean).join(' · '))}</p></div></header>
      ${destacado(p)}
      ${d.conBancos() ? '' : `<p class="comercio-bancos">Marcá tus bancos y ponemos los tuyos primero. <button type="button" class="enlace" data-elegir-bancos>Elegir bancos</button></p>`}
      ${p.puedenSerVarios ? `<p class="aviso-nombre">${icono('aviso')}<span>Puede haber más de un negocio con este nombre. Fijate en cada promo que sea el tuyo.</span></p>` : ''}
      ${secciones.length > 1 ? `<nav class="comercio-indice" aria-label="Partes de la página">${secciones.map(([s, , c]) => `<button type="button" class="chip" data-ir-seccion="${s}">${nombres[s]}${c ? ` (${c})` : ''}</button>`).join('')}</nav>` : ''}
      ${p.hoy.length ? `<section id="comercioHoy" class="comercio-seccion"><h2 tabindex="-1">Hoy</h2>${grupos(p.hoy, 'hoy')}</section>` : ''}
      ${haySemana ? `<section id="comercioSemana" class="comercio-seccion"><h2 tabindex="-1">Esta semana</h2><p class="nota-ficha">El mejor descuento de cada día. Tocá uno para ver todos.</p>${p.semana.map(dia).join('')}</section>` : ''}
      ${p.cuotas.length ? `<section id="comercioCuotas" class="comercio-seccion"><h2 tabindex="-1">Cuotas sin interés</h2>${grupos(p.cuotas, 'cuotas', true)}</section>` : ''}
      ${p.despues.length ? `<section class="comercio-seccion"><h2>Más adelante</h2>${grupos(p.despues, 'despues', true)}</section>` : ''}
      <p class="nota-ficha comercio-nota">Antes de pagar, confirmá las condiciones en la app o la página de tu banco.</p>`;
  }

  async function pintar(y) {
    const n = ++pedido;
    let r;
    try { r = clave ? await d.traer(clave) : null; } catch {
      if (n !== pedido) return;
      raiz.removeAttribute('aria-busy');
      raiz.innerHTML = `${volver}<ul class="grilla">${d.vacio('No se pudieron cargar las promos', 'Revisá tu conexión y probá de nuevo.', 'aviso')}</ul><button type="button" class="boton-secundario ver-mas" data-reintentar>Probar de nuevo</button>`;
      return;
    }
    if (n !== pedido) return; // ya se abrió otro
    raiz.removeAttribute('aria-busy');
    pagina = r;
    dibujar();
    if (y) scrollTo(0, y);
  }

  raiz.addEventListener('toggle', (ev) => { const id = ev.target.dataset?.plegado; if (id) ev.target.open ? abiertos.add(id) : abiertos.delete(id); }, true);
  raiz.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-volver]')) return d.volver();
    if (ev.target.closest('[data-elegir-bancos]')) return d.elegirBancos();
    if (ev.target.closest('[data-reintentar]')) return pintar();
    const s = ev.target.closest('[data-ir-seccion]')?.dataset.irSeccion;
    const destino = s && raiz.querySelector(`#comercio${s}`);
    if (destino) { destino.scrollIntoView({ block: 'start' }); destino.querySelector('h2').focus({ preventScroll: true }); }
  });

  return {
    /** Abre un comercio. `y`: hasta dónde había bajado, si vuelve con "atrás". */
    abrir(nueva, y = 0) {
      if (nueva !== clave || !pagina) {
        if (nueva !== clave) abiertos.clear();
        clave = nueva; pagina = null;
        raiz.setAttribute('aria-busy', 'true');
        raiz.innerHTML = `${volver}<p class="estado" role="status">Juntando sus promos…</p><div class="comercio-espera" aria-hidden="true"><i></i><i></i><i></i></div>`;
      }
      scrollTo(0, y);
      return pintar(y);
    },
    pintar: () => pintar(),
  };
}
