// Utilidades de texto y fechas (zona horaria de Argentina).

const ZONA = 'America/Argentina/Buenos_Aires';

export const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']; // índice 0 = lunes
export const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** minúsculas, sin acentos, sin signos: "McDonald's" -> "mcdonalds" */
export function normalizar(s = '') {
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&amp;/g, '&')
    .replace(/[^a-z0-9&]+/g, ' ')
    .trim();
}

export const compacto = (s) => normalizar(s).replace(/\s+/g, '');

/** Fecha de hoy en Argentina como 'YYYY-MM-DD'. */
export function hoyAR(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

/**
 * Último día en que la promo se puede usar: "miércoles" con fin el domingo termina el miércoles anterior.
 * null si no tiene fecha de fin. Si ningún día cae dentro de la vigencia, vale la fecha de fin tal cual.
 */
export function ultimoDia({ desde, hasta, dias }) {
  if (!hasta || !dias?.length || dias.length >= 7) return hasta ?? null;
  const fin = Date.parse(`${hasta}T12:00:00Z`);
  if (Number.isNaN(fin)) return hasta;
  for (let i = 0; i < 7; i++) {
    const d = new Date(fin - i * 86_400_000);
    if (!dias.includes(d.getUTCDay() || 7)) continue;
    const u = d.toISOString().slice(0, 10);
    return desde && u < desde ? hasta : u;
  }
  return hasta;
}

/** Día de la semana de una fecha 'YYYY-MM-DD': 1 = lunes ... 7 = domingo. */
export function diaSemana(fechaISO) {
  const d = new Date(`${fechaISO}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return d === 0 ? 7 : d;
}

/** 'DD-MM-YYYY' o 'DD/MM/YYYY' -> 'YYYY-MM-DD' */
export function fechaDMY(s) {
  const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/.exec(String(s ?? '').trim());
  if (!m) return null;
  const anio = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${anio}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** Distancia de edición (Levenshtein), para tolerar "macdonalds" vs "mcdonalds". */
export function distancia(a, b) {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Lee "Lunes, Miércoles y Viernes" / "Todos los días" -> [1,3,5] ([] = todos). */
export function diasDesdeTexto(texto = '') {
  const t = normalizar(texto);
  if (!t || /todos los dias/.test(t)) return [];
  const claves = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
  const dias = [];
  claves.forEach((c, i) => { if (t.includes(c)) dias.push(i + 1); });
  // "lunes a viernes"
  const rango = /(lunes|martes|miercoles|jueves|viernes|sabado|domingo) a (lunes|martes|miercoles|jueves|viernes|sabado|domingo)/.exec(t);
  if (rango) {
    const a = claves.indexOf(rango[1]) + 1;
    const b = claves.indexOf(rango[2]) + 1;
    for (let d = a; d <= b; d++) if (!dias.includes(d)) dias.push(d);
  }
  return dias.sort((x, y) => x - y);
}

export function textoDias(dias) {
  if (!dias?.length || dias.length === 7) return 'todos los días';
  return dias.map((d) => DIAS_LARGOS[d - 1]).join(', ');
}

/** Saca reglas CSS que algunos bancos dejan mezcladas en sus textos ("100% de ahorro y #x > div { … }"). */
/** Nombre de comercio con códigos de página web sin traducir ("L&#39;Artisan", "Mimo &amp; Co"). */
export function nombreLimpio(s) {
  if (!s || !/&[#\w]+;|#amp/.test(s)) return s;
  return s.replace(/(\p{L})(?:&amp;amp;|#amp#amp#)(?=\p{Ll})/gu, '$1ñ') // la ñ llegó rota dos veces: "Camari&amp;amp;as"
    .replace(/#amp#/g, '&').replace(/&amp;/g, '&')
    .replace(/&#(\d{2,5});/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
    .replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
}

export function sinCss(s) {
  if (!s || !s.includes('{')) return s;
  const limpio = s.replace(/(?:[#.][A-Za-z][\w-]*|\[[a-z-]+[*^$~|]?=)[^{}]*\{[^{}]*(?:\}|$)/g, ' ').replace(/\s+/g, ' ').trim();
  return limpio === s ? s : limpio.replace(/\s+(?:y|e|,)$/i, '');
}
