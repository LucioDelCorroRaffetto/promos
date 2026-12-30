// Fuente: Club La Voz, de Córdoba (club.lavoz.com.ar), páginas públicas, sin login. No publica robots.txt (404) y
// ni el reglamento del club ni los términos del diario prohíben leer el catálogo.
// 1) Listado /beneficios?page=N (~16 páginas de 15). 2) Página de cada comercio, con sus promos, días y vigencia:
// solo los nuevos o cambiados, y un repaso cada 15 días.
import { esperar } from './http.js';
import { armarTitulo, conDetalle, datosNext, jsonDespuesDe, leerTope, leerValor, limpio, pedirTexto, resumir, rubroDe, textoNext } from './clubes.js';

const WEB = 'https://club.lavoz.com.ar';

export const info = { id: 'clublavoz', entidad: 'clublavoz', nombre: 'Club La Voz', pausaMs: 1_000 };

const DIA = { lunes: 1, martes: 2, 'miércoles': 3, miercoles: 3, jueves: 4, viernes: 5, 'sábado': 6, sabado: 6, domingo: 7 };
const dato = (v) => (v == null || v === '$undefined' ? '' : v);
const fecha = (s) => (/^\d{4}-\d{2}-\d{2}/.test(dato(s)) ? s.slice(0, 10) : null);

/** Una página del listado -> { comercios, total, ultima } */
export function leerListado(html = '') {
  const d = jsonDespuesDe(datosNext(html), '"initialData":');
  if (!Array.isArray(d?.promotions)) throw new Error('Club La Voz: el listado no trae comercios (¿cambió la página?)');
  return {
    total: d.total ?? null,
    ultima: d.lastPage ?? 1,
    comercios: d.promotions.filter((p) => p.id && p.store?.slug && !/^pruebas?\b/i.test(p.store.name ?? '')).map((p) => ({ clave: p.id, huella: `${p.discount}|${p.tiene_beneficio_especial}`, url: `${WEB}/promociones/${p.store.slug}-${p.id}` })),
  };
}

export function leerComercio(html, url) {
  const datos = datosNext(html);
  const s = jsonDespuesDe(datos, '"initialStore":');
  if (!s?.id || !Array.isArray(s.promotions)) throw new Error('la página no trae las promos');
  const comercio = limpio(s.name);
  const zonas = [...new Set((s.offices ?? []).map((o) => limpio(dato(o.name))).filter(Boolean))].slice(0, 6);
  const promos = s.promotions.map((p) => {
    const texto = limpio(textoNext(datos, p.description));
    const n = Number(p.discount) || 0;
    // El sitio carga los 2x1 como 50 y los regalos como 100: manda lo que dice el texto.
    const delTexto = leerValor(texto);
    const cargado = p.tipo_descuento && p.tipo_descuento !== 'porcentaje' ? null : n > 0 && n < 100 ? `${n}%` : null;
    const esNxM = /x/.test(delTexto.valor ?? '');
    const valor = esNxM ? delTexto.valor : cargado;
    const dias = [...new Set((p.daysApplied ?? []).map((d) => DIA[d.day]).filter(Boolean))].sort((a, b) => a - b);
    const terminos = [p, s].map((x) => limpio(textoNext(datos, x.termsConditions))).find((t) => /\p{L}/u.test(t)) ?? '';
    return {
      id: `clublavoz:${s.id}-${dato(p.id) || 'base'}`,
      entidad: 'clublavoz',
      comercio,
      rubro: rubroDe([dato(s.category)?.name].filter(Boolean), comercio),
      titulo: armarTitulo(valor, texto),
      descuentoPct: valor && !esNxM ? leerValor(`${valor} ${texto}`).pct : null,
      cuotas: null,
      tope: leerTope(texto) ?? leerTope(terminos),
      dias: dias.length === 7 ? [] : dias,
      desde: fecha(p.sinceDate),
      hasta: fecha(p.limitDate),
      medios: [],
      condiciones: [texto.length > 140 ? resumir(texto, 300) : '', resumir(terminos, 450), zonas.length ? `Locales: ${zonas.join(', ')}.` : ''].filter(Boolean).join(' '),
      url,
      fuente: 'clublavoz',
    };
  });
  return [...new Map(promos.map((p) => [p.id, p])).values()];
}

export async function leer({ anteriores = new Map(), maxPaginas = Infinity, maxDetalles = 300, log = () => {}, pausaMs = info.pausaMs } = {}) {
  const vistos = new Map();
  let completa = true;
  let total = null;
  for (let p = 1, ultima = 1; p <= ultima; p++) {
    if (p > maxPaginas) { completa = false; break; }
    if (p > 1) await esperar(pausaMs);
    let r;
    try {
      r = leerListado(await pedirTexto(`${WEB}/beneficios?page=${p}`));
    } catch (e) {
      if (p === 1) throw e;
      log(`  clublavoz: no pude leer la página ${p}: ${e.message}`);
      completa = false;
      break;
    }
    ultima = Math.min(r.ultima, 100);
    total = r.total;
    for (const c of r.comercios) vistos.set(c.clave, c);
  }
  // Si el paginado repite páginas o se corta, faltan comercios: no hay que borrar los que no se vieron.
  if (total != null && vistos.size < total * 0.95) completa = false;
  log(`  clublavoz: ${vistos.size}/${total ?? '?'} comercios en el listado`);
  const items = [...vistos.values()].map(({ clave, huella, url }) => ({ clave, huella, pedir: async () => leerComercio(await pedirTexto(url), url) }));
  const { promos } = await conDetalle(items, { anteriores, nombre: 'clublavoz', pausaMs, maxDetalles, diasRepaso: 15, log });
  return { promos, completa };
}
