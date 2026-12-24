// Reconoce el banco / billetera / tarjeta de una promo a partir de textos libres
// ("Banco Columbia", "logo_naranjax2.png", "Modo,BNA", "TARJETAS DE CRÉDITO CABAL EMITIDAS POR CREDICOOP").
// Lo usan las fuentes de comercios (Coto, Día...), que publican promos de muchas entidades.
//
// Ids: los de ENTIDADES en src/modelo.js. Los marcados "NUEVA" todavía no están ahí (ver NUEVAS_ENTIDADES).
import { normalizar } from '../texto.js';
import { ENTIDADES } from '../modelo.js';

/** Entidades que estas fuentes pueden devolver; NUEVAS_ENTIDADES = las que todavía no están en ENTIDADES. */
const CANDIDATAS = [
  { id: 'columbia', nombre: 'Banco Columbia', tipo: 'banco' },
  { id: 'bancodelsol', nombre: 'Banco del Sol', tipo: 'banco' },
  { id: 'bancor', nombre: 'Banco de Córdoba (Bancor)', tipo: 'banco' },
  { id: 'entrerios', nombre: 'Banco Entre Ríos', tipo: 'banco' },
  { id: 'corrientes', nombre: 'Banco de Corrientes', tipo: 'banco' },
  { id: 'sidecreer', nombre: 'Sidecreer', tipo: 'tarjeta' },
  { id: 'visa', nombre: 'Visa', tipo: 'tarjeta' },
  { id: 'mastercard', nombre: 'Mastercard', tipo: 'tarjeta' },
  { id: 'amex', nombre: 'American Express', tipo: 'tarjeta' },
  { id: 'cabal', nombre: 'Cabal', tipo: 'tarjeta' },
  { id: 'anses', nombre: 'ANSES (jubilados, AUH, prestaciones)', tipo: 'programa' },
  { id: 'tarjetaba', nombre: 'Ciudadanía Porteña (Tarjeta BA)', tipo: 'programa' },
  { id: 'carrefour', nombre: 'Carrefour Banco / Mi Carrefour', tipo: 'comercio' },
  { id: 'clublanacion', nombre: 'Club La Nación', tipo: 'club' },
  { id: 'coto', nombre: 'Coto (Comunidad Coto / tarjeta TCI)', tipo: 'comercio' },
  { id: 'todos', nombre: 'Todos los medios de pago', tipo: 'otro' },
];

export const NUEVAS_ENTIDADES = CANDIDATAS.filter((e) => !ENTIDADES.some((x) => x.id === e.id));

// Orden importa: lo más específico primero ("banco provincia de cordoba" antes que "provincia",
// "ciudadania portena" antes que "ciudad", "naranja" antes que "mastercard" en "Naranja X Mastercard").
const REGLAS = [
  ['bancor', /\b(bancor|banco de cordoba|provincia de cordoba|cordobesa)\b/],
  ['bpn', /\b(bpn|neuquen)\b/],
  ['tarjetaba', /\b(ciudadania portena|tarjeta ba)\b/],
  ['clublanacion', /\bclub la nacion\b/],
  ['carrefour', /\b(carrefour|cuenta digital|banco de servicios financieros)\b/],
  ['mercadopago', /\b(mercado ?pago|mp)\b/],
  ['personalpay', /\bpersonal ?pay\b/],
  ['naranjax', /\bnaranja\b/],
  ['uala', /\buala\b/],
  ['prex', /\bprex\b/],
  ['binance', /\bbinance\b/],
  ['provincia', /\b(cuenta ?dni|banco provincia|bapro|provincia)\b/],
  ['galicia', /\bgalicia\b/],
  ['bbva', /\b(bbva|frances)\b/],
  ['santander', /\bsantander\b/],
  ['nacion', /\b(bna|banco nacion|banco de la nacion|nacion)\b/],
  ['macro', /\b(macro|bma)\b/],
  ['icbc', /\bicbc\b/],
  ['supervielle', /\b(supervielle|superville)\b/],
  ['ciudad', /\b(banco ciudad|ciudad)\b/],
  ['credicoop', /\b(credicoop|crediccop)\b/],
  ['patagonia', /\bpatagonia\b/],
  ['hipotecario', /\bhipotecario\b/],
  ['comafi', /\bcomafi\b/],
  ['columbia', /\bcolumbia\b/],
  ['sanjuan', /\b(banco )?san juan\b/],
  ['santafe', /\b(banco )?santa fe\b/],
  ['santacruz', /\b(banco )?santa cruz\b/],
  ['chubut', /\bchubut\b/],
  ['bse', /\b(bse|santiago del estero)\b/],
  ['bica', /\bbica\b/],
  ['piano', /\bbanco piano\b/],
  ['dino', /\bbanco dino\b/],
  ['brubank', /\bbrubank\b/],
  ['yoy', /\byoy\b/],
  ['buepp', /\bbuepp\b/],
  ['bancodelsol', /\b(banco del sol|bancodelsol)\b/],
  ['entrerios', /\b(entre rios|bersa)\b/],
  ['corrientes', /\bcorrientes\b/],
  ['sidecreer', /\bsidecreer\b/],
  ['anses', /\b(anses|jubilad\w*|pensionad\w*)\b/],
  ['coto', /\b(comunidad|tci)\b/],
  ['amex', /\b(american express|amex)\b/],
  ['cabal', /\bcabal\b/],
  ['mastercard', /\bmaster ?card\b|\bmaster\b/],
  ['visa', /\bvisa\b/],
  ['modo', /\bmodo\b/],
];

/** Primera entidad que aparece en el texto (según el orden de REGLAS), o null. */
export function entidadDesdeTexto(...textos) {
  for (const texto of textos) {
    // "logo_naranjax2.png" -> "logo naranjax2 png": se separan letras de números.
    const t = ` ${normalizar(String(texto ?? '').replace(/[_.-]/g, ' ').replace(/(\D)(\d)/g, '$1 $2'))} `;
    for (const [id, re] of REGLAS) if (re.test(t)) return id;
    if (/\bnaranjax\b/.test(t)) return 'naranjax';
  }
  return null;
}

/** Todas las entidades distintas que aparecen en el texto, en orden de REGLAS. */
export function entidadesDesdeTexto(texto = '') {
  const t = ` ${normalizar(texto)} `;
  return REGLAS.filter(([, re]) => re.test(t)).map(([id]) => id);
}

/** Medios de pago mencionados en un texto (términos y condiciones, descripción). */
export function mediosDesdeTexto(texto = '') {
  const t = ` ${normalizar(texto)} `;
  const medios = new Set();
  if (/\bcredito\b/.test(t)) medios.add('credito');
  if (/\bdebito\b/.test(t) && !/debito automatico/.test(t)) medios.add('debito');
  if (/\bprepagas?\b/.test(t)) medios.add('prepaga');
  if (/\bqr\b/.test(t)) medios.add(/\bmodo\b/.test(t) ? 'qr-modo' : 'qr');
  else if (/\bmodo\b/.test(t)) medios.add('modo');
  if (/\bnfc\b|sin contacto|contactless/.test(t)) medios.add('nfc');
  if (/\bvisa\b/.test(t)) medios.add('visa');
  if (/\bmaster ?card\b/.test(t)) medios.add('mastercard');
  if (/american express|\bamex\b/.test(t)) medios.add('amex');
  if (/\bcabal\b/.test(t)) medios.add('cabal');
  return [...medios];
}

/**
 * "TOPE DE REINTEGRO $10.000 (DIEZ MIL PESOS) POR TRANSACCION" -> { monto: 10000, frecuencia: 'Por compra' }
 * "Sin tope de reintegro" -> null.
 */
export function topeDesdeTexto(texto = '') {
  const s = String(texto ?? '');
  const m = /tope[^$]{0,40}?\$\s*([\d.]+(?:,\d+)?)([^.$]{0,80})/i.exec(s);
  if (!m) return null;
  const monto = Number(m[1].replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(monto) || monto <= 0) return null;
  const t = normalizar(m[2]);
  const frecuencia = /por dia|diari/.test(t) ? 'Diario'
    : /semana/.test(t) ? 'Semanal'
    : /por mes|mensual|mes calendario/.test(t) ? 'Mensual'
    : /transaccion|por compra|por ticket|por operacion/.test(t) ? 'Por compra'
    : /vigencia|promocion|por cliente|por cuenta|por usuario/.test(t) ? 'Por vigencia'
    : null;
  return { monto, frecuencia };
}

/** Todas las fechas dd/mm/aaaa del texto, como 'YYYY-MM-DD'. */
export function fechasDesdeTexto(texto = '') {
  return [...String(texto ?? '').matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/g)].map(([, d, m, a]) =>
    `${a.length === 2 ? `20${a}` : a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
}
