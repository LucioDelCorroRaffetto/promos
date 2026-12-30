// Qué tarjeta pide cada promo y si va con lo que cargaste en tu perfil (opcional: ver public/tarjetas.js).
// Ante la duda no se descarta nada: solo es "no" cuando el banco lo dice y vos cargaste lo contrario.
import { ENTIDADES } from './modelo.js';

const MARCAS = { visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex', cabal: 'Cabal' };
const TIPOS = { credito: 'crédito', debito: 'débito' };
const RE_MARCA = { visa: /\bvisa\b/, mastercard: /master ?card/, amex: /american express|\bamex\b/, cabal: /\bcabal\b/ };
// Se puede pagar sin tarjeta: que además nombren el crédito no quiere decir que haga falta.
const SIN_TARJETA = new Set(['dinero-en-cuenta', 'cuenta-dni', 'buepp', 'app-ciudad', 'prepaga', 'qr-mercadopago']);
// Sus lectores sacan la marca de buscarla en los legales (que también nombran lo que NO entra): se confirma con el texto.
const MARCA_DUDOSA = new Set(['santander', 'supervielle', 'patagonia', 'brubank', 'provincia']);
const POR_ID = new Map(ENTIDADES.map((e) => [e.id, e]));
const esBanco = (id) => POR_ID.get(id)?.tipo === 'banco';
const plano = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const unir = (l) => l.join(', ').replace(/, ([^,]+)$/, ' o $1');

/**
 * La tarjeta que pide una promo: { tipos: ['credito'], marcas?: ['visa'] }, o null si no limita o no queda claro.
 * Se calcula al armar los datos, con el texto entero.
 */
export function tarjetaQuePide(p) {
  const m = p.medios ?? [];
  if (!esBanco(p.entidad) && p.entidad !== 'modo' && POR_ID.get(p.entidad)?.tipo !== 'tarjeta') return null; // las billeteras no tienen crédito ni débito
  const tipos = Object.keys(TIPOS).filter((t) => m.includes(t));
  if (!tipos.length || m.some((x) => SIN_TARJETA.has(x))) return null;
  if (p.cuotas && !p.descuentoPct && tipos.includes('debito')) return null; // cuotas con débito: el banco cargó mal alguna de las dos
  let marcas = Object.keys(MARCAS).filter((x) => m.includes(x));
  if (MARCA_DUDOSA.has(p.fuente)) {
    const t = plano(`${p.titulo} ${p.condiciones}`);
    if (Object.keys(MARCAS).some((x) => RE_MARCA[x].test(t) !== marcas.includes(x))) marcas = [];
  }
  if (marcas.length === Object.keys(MARCAS).length) marcas = [];
  if (tipos.length === 2 && !marcas.length) return null;
  return { tipos, ...(marcas.length ? { marcas } : {}) };
}

/** "Pide crédito Visa o Mastercard" */
export function textoPide(t) {
  if (!t) return '';
  const marcas = unir((t.marcas ?? []).map((x) => MARCAS[x]));
  return t.tipos.length === 2 ? `Pide ${marcas}, de crédito o débito` : `Pide ${TIPOS[t.tipos[0]]}${marcas ? ` ${marcas}` : ''}`;
}

/** Los segmentos que nombra un requisito: "Solo clientes o tarjetas Black y Platinum" -> ['Black', 'Platinum'] */
const segmentosDe = (r) => r.texto.replace(/^Solo (?:clientes o tarjetas|clientes Macro) /, '').split(/, | y /);

/**
 * ¿Va con lo que cargaste de ese banco?
 * falta: por qué no ("Pide crédito"), '' si va o no se sabe · seguro: cargaste todo lo que hace falta para saberlo
 * exclusiva: pide un segmento, sueldo o jubilación, y lo tenés
 */
export function revisar(p, tarjetas, id = p.entidad) {
  const mio = tarjetas?.bancos?.[id];
  let seguro = true; let exclusiva = false;
  const no = (falta) => ({ falta, seguro: true, exclusiva: false });
  const t = p.tarjeta;
  if (t && !mio?.tipos?.length) seguro = false;
  else if (t && !(mio.tipos.includes('debito') && t.tipos.includes('debito'))) {
    if (!(mio.tipos.includes('credito') && t.tipos.includes('credito'))) return no(`Pide ${unir(t.tipos.map((x) => TIPOS[x]))}`);
    if (t.marcas && !mio.marcas?.length) seguro = false;
    else if (t.marcas && !t.marcas.some((x) => mio.marcas.includes(x))) return no(t.marcas.length > 2 ? 'Pide otra tarjeta' : `Pide ${unir(t.marcas.map((x) => MARCAS[x]))}`);
  }
  for (const r of p.requisitos ?? []) {
    let tiene;
    if (r.tipo === 'jubilados') tiene = tarjetas?.jubilado;
    else if (r.tipo === 'sueldo') tiene = tarjetas?.cobra?.includes(id);
    else if (r.tipo === 'segmento') {
      const pide = segmentosDe(r);
      // Solo cuenta como "no" si en el perfil pudiste elegir alguno de los que pide.
      tiene = mio?.segmentos && (pide.some((s) => mio.segmentos.includes(s)) || (pide.some((s) => POR_ID.get(id)?.segmentos?.includes(s)) ? false : undefined));
    } else continue;
    if (tiene === false) return no({ jubilados: 'Solo jubilados', sueldo: 'Pide cobrar ahí' }[r.tipo] ?? `Solo ${unir(segmentosDe(r))}`);
    if (tiene) exclusiva = true; else seguro = false;
  }
  return { falta: '', seguro, exclusiva: exclusiva && seguro };
}

/**
 * ¿Podés usar esta promo? tengo: true, false, o null si no se sabe. Las de MODO se pagan desde la app de cada banco:
 * si nombra bancos, hace falta uno de esos (null: marcaste solo MODO); si no, MODO o cualquier banco.
 * falta y exclusiva: ver revisar() · aclara: lo poco común que pide y no cargaste ("Pide crédito Amex")
 */
export function comoLoTengo(p, mios, tarjetas = null) {
  if (!mios.size) return { tengo: null };
  let con; // con cuáles de los tuyos se paga
  if (p.entidad === 'modo') {
    const pide = p.meta?.bancos;
    const bancos = [...mios].filter(esBanco);
    con = pide?.length ? pide.filter((b) => mios.has(b)) : bancos;
    if (!con.length) return { tengo: mios.has('modo') && !(pide?.length && bancos.length) ? (pide?.length ? null : true) : false };
  } else if (mios.has(p.entidad) || p.entidad === 'todos') con = [p.entidad];
  // Promos de Visa, Amex...: alcanza con tener una de crédito, sea del banco que sea.
  else if (p.entidad in MARCAS && (!p.tarjeta || p.tarjeta.tipos.includes('credito')) && [...mios].some((b) => tarjetas?.bancos?.[b]?.marcas?.includes(p.entidad))) return { tengo: true };
  else return { tengo: false };

  const r = con.map((id) => revisar(p, tarjetas, id));
  const van = r.filter((x) => !x.falta);
  if (!van.length) return { tengo: false, falta: r[0].falta };
  const t = p.tarjeta;
  const rara = t && (t.marcas?.length === 1 || t.tipos.join() === 'debito');
  return { tengo: true, ...(van.some((x) => x.exclusiva) ? { exclusiva: true } : {}), ...(rara && !van.some((x) => x.seguro) ? { aclara: textoPide(t) } : {}) };
}
