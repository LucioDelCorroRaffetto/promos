// Lee en el texto de una promo qué pide además de pagar con esa tarjeta: ser cliente nuevo, un código,
// cobrar el sueldo ahí, un mínimo de compra... Solo marca lo que el texto dice claramente.
import { sinCss } from './texto.js';

const plano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SEGMENTOS = [['eminent', 'Eminent'], ['identite', 'Identité'], ['selecta', 'Selecta'], ['select', 'Select'], ['duo', 'Duo'], ['singular', 'Singular'], ['unico', 'Único'], ['black', 'Black'], ['signature', 'Signature'], ['infinite', 'Infinite'], ['platinum', 'Platinum'], ['gold', 'Gold'], ['sorpresa santander', 'Sorpresa'], ['plan plus', 'Plan Plus'], ['plan ultra', 'Plan Ultra']];
const NOMBRES = SEGMENTOS.map(([k]) => k).join('|');
const RE_SEGMENTO = new RegExp(`(?:exclusiv\\w*|solo (?:para|con)|valida con tus tarjetas|\\bsgto\\b)[^.!]{0,70}\\b(?:${NOMBRES})\\b[^.!]{0,60}`);

// "Pagando …, eligiendo tus Tarjetas Éminent." (o "Éminent Visa Signature."): si es la única que nombra, es solo para esas.
const RE_ELIGIENDO = new RegExp(`eligiendo tus? tarjetas? (${NOMBRES})(?: (?:visa|mastercard|american express|black|signature|platinum))*\\s*(?:\\.|$)`);

function segmento(t) {
  const unica = RE_ELIGIENDO.exec(t);
  if (unica) return `Solo clientes o tarjetas ${SEGMENTOS.find(([k]) => k === unica[1])[1]}`;
  const m = RE_SEGMENTO.exec(t);
  // "Clásica, Gold y Platinum" no es una restricción: entran todas.
  if (!m || /clas+ic|internacional|todas las tarjetas/.test(m[0])) return null;
  const n = SEGMENTOS.filter(([k]) => new RegExp(`\\b${k}\\b`).test(m[0])).map(([, v]) => v).slice(0, 3);
  return `Solo clientes o tarjetas ${n.join(', ').replace(/, ([^,]+)$/, ' y $1')}`;
}

/** Programas y planes del banco que no están en la lista de segmentos. */
function programa(t, p) {
  const comercio = plano(String(p.comercio ?? ''));
  if (/suscript\w* a sorpresa santander/.test(t)) return 'Solo suscriptos a Sorpresa Santander';
  if (/macroselecta/.test(p.id ?? '')) return 'Solo clientes Macro Selecta';
  if (/exclusivo plan ultra/.test(t)) return 'Solo con el Plan Ultra';
  if (/organizadores superfamilia/.test(comercio)) return 'Solo organizadores de SuperFamilia';
  if (/^(?:gastronomia|supermercados?|combustibles?|farmacias?) black$/.test(comercio)) return 'Solo clientes o tarjetas Black';
  return null;
}

/** @returns {{tipo: string, texto: string}[]} lo que más limita, primero */
export function requisitos(p) {
  // Personal Pay les pone "Compra Online Exclusivo" a todas, hasta a las de QR: no dice nada.
  const crudo = [p.titulo, p.condiciones].filter(Boolean).map((s) => sinCss(String(s))).join(' . ').replace(/compra online exclusivo/i, '');
  const t = plano(crudo).replace(/\s+/g, ' ');
  const r = [];
  const sumar = (tipo, texto) => { if (texto) r.push({ tipo, texto }); };

  if (/(?:usuari|client|cuent|soci)\w* nuev|nuev[oa]s (?:usuari|client|cuenta|soci)|primer(?:[ao]s? |os? | )(?:\d+ )?(?:compra|viaje|pedido|transaccion|consumo)(?!\w* del (?:mes|dia))/.test(t)) sumar('nuevos', /sin (?:viajes|compras|pedidos)/.test(t) ? 'Solo clientes nuevos, o que hace mucho no la usan' : 'Solo clientes nuevos o primeras compras');

  const sueldo = /(?:exclusiv\w*|(?<!no )solo) [^.!]{0,60}(?:plan sueldo|haberes|sueldo)/.test(t) || /plan sueldo/.test(plano(String(p.titulo ?? '')));
  // "5% adicional para jubilados" suma, no deja afuera al resto.
  const jub = /[^.!]{0,40}(?:exclusiv\w*|(?<!no )solo|para(?: todos los)?) (?:[^.!]{0,40} )?(?:jubilad|pensionad)|beneficiari\w+ de anses/.exec(t);
  const jubilados = Boolean(jub) && !/adicional|extra\b/.test(jub[0]);
  if (sueldo) sumar('sueldo', jubilados ? 'Solo si cobrás el sueldo o la jubilación en el banco' : 'Solo si cobrás el sueldo en el banco');
  else if (jubilados) sumar('jubilados', 'Solo jubilados o pensionados');
  // Jubilados que solo figura en el nombre ("Todas las farmacias Jubilados").
  else if (/\bjubilados?\b/.test(plano(String(p.comercio ?? '')))) sumar('jubilados', 'Solo jubilados o pensionados');

  const credencial = /\bsolo con credencial ([^.]{3,40})\./i.exec(crudo)?.[1]; // niveles de los clubes
  sumar('segmento', credencial ? `Solo con credencial ${credencial}` : segmento(t) ?? programa(t, p));

  const cod = /(?:c[oó]digo|cup[oó]n)(?: promocional| de descuento)?\s*:?\s*["“”']?([A-Z0-9]{5,20})(?![A-Za-z0-9])/i.exec(crudo)?.[1];
  if (cod && cod === cod.toUpperCase() && /[A-Z]/.test(cod)) sumar('codigo', `Con el código ${cod}`);

  if (/\binscribi(?:rte|te|endote)|(?:registrate|registrandote|activa(?:r|ndo)?|activala|adherite) [^.!]{0,30}(?:promo|benefic|descuento)/.test(t)) sumar('activar', 'Hay que inscribirse o activarla antes');

  const min = /(?:(?<!sin (?:monto |compra |importe )?)minim[oa]s?|(?:compras?|ventas?|consumos?|montos?|importes?) (?:iguales o |igual o )?(?:superior|mayor)(?:es)?)(?:(?!tope|reintegro|descuento)[^$.!]){0,45}\$\s?(\d[\d.]*)/.exec(t);
  const monto = min ? Number(min[1].replace(/\./g, '')) : 0;
  if (monto >= 1000) sumar('minimo', `Compra mínima $${monto.toLocaleString('es-AR')}`);

  if (/exclusiv\w* (?:online|web|e-?commerce|(?:en |por )?(?:la )?tienda online)|exclusiv\w* para compras online|solo (?:online|compras online)/.test(t)) sumar('online', 'Solo comprando online');
  else if (/exclusiv\w* (?:presencial|en (?:sucursal|local))|no (?:aplica|valid[ao])[^.!]{0,30} (?:online|web)/.test(t)) sumar('local', 'Solo comprando en el local');

  if (/hasta agotar|stock (?:limitado|disponible|total)|dure el stock/.test(t)) sumar('stock', 'Hasta agotar stock');
  return r;
}

/** Las que dejan afuera a mucha gente: van un poco más abajo en la portada. */
export const RESTRICTIVOS = new Set(['nuevos', 'sueldo', 'jubilados', 'segmento']);
