#!/usr/bin/env node
// Ofertas de canales PÚBLICOS de Telegram (vista web t.me/s/<canal>, sin login).
// No son promos bancarias: van a data/ofertas.json y a la pestaña "Ofertas" de la web.
//   node src/ofertas.js [--dias 3] [--archivo data/ofertas.json]
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { esperar } from './fuentes/http.js';
import { tipoImagen } from './logos.js';
import { diaSemana, hoyAR } from './texto.js';
import { requisitos } from './requisitos.js';
import { marcaDe } from '../public/marcas.js';

const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

/** Canales públicos que se leen. Para sumar uno: agregalo acá (usuario de t.me). */
export const CANALES = [
  { id: 'Ofertas_y_Promos', nombre: 'Max - Ofertas y Promos', tema: 'compras' },
  { id: 'CuponesMLar', nombre: 'Cupones Mercado Libre Argentina', tema: 'compras', tienda: 'Mercado Libre', cupones: true },
  { id: 'ofertasssml', nombre: 'Ofertasssml', tema: 'compras', tienda: 'Mercado Libre' },
  { id: 'cazadordeofertasar', nombre: 'Cazador de Ofertas', tema: 'compras', tienda: 'Mercado Libre' },
  { id: 'promoductos', nombre: 'Promoductos', tema: 'compras' },
  { id: 'promocionesaereas', nombre: 'Promociones Aéreas en Argentina', tema: 'viajes' },
  { id: 'turismocityar', nombre: 'Turismocity Argentina', tema: 'viajes' },
  { id: 'OpAinfo', nombre: 'InfoViajera', tema: 'viajes' },
];

const ENTIDADES_HTML = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#33;': '!', '&#036;': '$', '&nbsp;': ' ' };
const desescapar = (s) => s.replace(/&(amp|lt|gt|quot|#39|#33|#036|nbsp);/g, (m) => ENTIDADES_HTML[m] ?? m)
  .replace(/&#(\d+);/g, (_, n) => (Number(n) <= 0x10ffff ? String.fromCodePoint(Number(n)) : ''));

/** HTML del mensaje -> texto plano (emojis de <i class="emoji"><b>X</b></i> incluidos). */
export function textoPlano(html = '') {
  return desescapar(html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<i class="emoji"[^>]*><b>([^<]*)<\/b><\/i>/g, '$1')
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** "$ 13.949", "ARS 1.234,50", "U$D 1.123" -> { monto, moneda } (el primero que aparezca). */
export function leerPrecio(texto = '') {
  const m = /(U\$[DS]|USD|US\$|\$|\bARS)\s?(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?(?!\d|[.,]\d|\s*(?:%|mil\b|mill))/i.exec(texto);
  if (!m) return null;
  return { monto: Number(m[2].replace(/[.,]/g, '')), moneda: /u/i.test(m[1]) ? 'USD' : 'ARS' };
}

/**
 * Precio final de la oferta. Los canales suelen poner primero el precio viejo ("Antes $X / AHORA $Y",
 * "$X ➔ $Y"), y en los cupones los montos son descuento o compra mínima, no un precio.
 */
export function precioFinal(texto = '') {
  const ahora = /\bahora\b\s*:?\s*([^\n]*)/i.exec(texto);
  const conAhora = ahora && leerPrecio(ahora[1]);
  if (conAhora) return conAhora;
  const flecha = /\$\s?[\d.,]+\s*(?:➔|→|➡️?|->)\s*(\$\s?[\d.,]+)/u.exec(texto);
  if (flecha) return leerPrecio(flecha[1]);
  const limpio = texto
    .replace(/(?:U\$[DS]|USD|US\$|\$|ARS)\s?[\d.,]+\s*(?:off|de descuento|de reintegro|menos)/gi, '')
    .split('\n').filter((l) => !/antes|ahorr[aá]s|compra m[ií]nima|tope|m[ií]nim[oa]/i.test(l)).join('\n');
  return leerPrecio(limpio);
}

/** Texto sin datos de contacto de personas: mails, teléfonos y usuarios de Telegram. */
export const sinContactos = (s = '') => s
  .replace(/(?:https?:\/\/)?(?:www\.)?(?:wa\.me|api\.whatsapp\.com|t\.me)\/\S+/gi, '')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[mail]')
  .replace(/(?<![\w@/.])@[A-Za-z]\w{4,31}\b/g, '')
  .replace(/(?<![\d$.,/-])(?:\+\d{1,3}[\s-]?)(?:\d[\s-]?){8,12}\d\b/g, '[teléfono]')
  .replace(/\(0\d{2,4}\)\s?\d{3,4}[\s-]?\d{4}\b/g, '[teléfono]')
  .replace(/(wsp|whats?app|tel[eé]fono|tel\.|celular|consultas?|llam[aá](?:r|me)?)(?: al?)?\s*:?\s*(?:\+?54[\s-]?)?(?:9[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)?\d{3,4}[\s-]?\d{4}\b(?!\s*[gt]b)/gi, '$1 [teléfono]');

/** "CUPÓN: MELI20", "cupon MELI20", "código: XYZ" -> 'MELI20' */
export function leerCupon(texto = '') {
  const m = /(?:cup[oó]n|c[oó]digo)\s*[:\-–]?\s*([A-Z0-9][A-Z0-9_-]{3,24})\b/i.exec(texto);
  if (!m) {
    // Código solo en su renglón: "✨ VERANOEXPLOTA"
    if (!/cup[oó]n|c[oó]digo/i.test(texto)) return null;
    return /^[^\p{L}\p{N}\n]*([A-Z][A-Z0-9]{5,24})[^\p{L}\p{N}\n]*$/mu.exec(texto)?.[1] ?? null;
  }
  const c = m[1];
  return /^(de|del|para|con|en|por)$/i.test(c) || !/\d|[A-Z]{4,}/.test(c) ? null : c.toUpperCase();
}

const TIENDAS = [
  [/meli\.la|mercadolibre\.com|mercadolibre\.ar|mlstatic/, 'Mercado Libre'],
  [/amzn\.|amazon\./, 'Amazon'],
  [/temu\./, 'Temu'],
  [/shein\./, 'Shein'],
  [/aliexpress|s\.click\.ali/, 'AliExpress'],
  [/fravega/, 'Frávega'],
  [/carrefour/, 'Carrefour'],
  [/despegar|turismocity|almundo|aerolineas|flybondi|jetsmart|promociones-aereas/, 'Viajes'],
];
export const tiendaDe = (url = '') => TIENDAS.find(([re]) => re.test(url))?.[1] ?? null;

/** "Soja 400g: $505 (60% off) en Coto" -> 'COTO' (solo marcas conocidas). */
/** Hasta `max` letras sin partir una palabra ni un emoji. */
export function cortar(t, max = 140) {
  const letras = [...t];
  if (letras.length <= max) return t;
  const corto = letras.slice(0, max + 1).join('');
  const fin = corto.search(/\s\S*$/);
  return (fin > max / 2 ? corto.slice(0, fin) : letras.slice(0, max).join('')).trimEnd();
}

export const tiendaDelTitulo = (titulo = '') => marcaDe(/(?:\ben|\) en) ([\p{L} ]{3,25})(?:[.!]?$|, )/u.exec(titulo.trim())?.[1])?.texto ?? null;

/** Posts con una lista numerada de productos ("1. Soja 400g: $505 (60% off) en Coto") -> uno por producto. */
export function separarLista(m) {
  const renglones = m.texto.split('\n').map((l) => /^\d+\.\s+(.+)$/.exec(l.trim())?.[1]).filter(Boolean);
  // Cada link va con su renglón solo si hay uno por producto; si no, se podría poner el de otro.
  const parejos = m.links.length === renglones.length;
  const items = renglones.map((texto, i) => ({ ...m, id: `${m.id}-${i + 1}`, texto, imagen: null, links: parejos ? [m.links[i]] : [] })).filter((x) => leerPrecio(x.texto));
  return items.length < 3 ? [m] : items;
}

/** Página t.me/s/<canal> -> mensajes [{ id, fecha, texto, links, imagen }] */
export function mensajesDesdeHtml(html, canal) {
  const out = [];
  const partes = html.split('tgme_widget_message_wrap').slice(1);
  for (const p of partes) {
    const post = /data-post="([^"/]+)\/(\d+)"/.exec(p);
    if (!post) continue;
    const cuerpo = /<div class="tgme_widget_message_text(?![^"]*reply)[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(p);
    const fecha = /<time[^>]*datetime="([^"]+)"/.exec(p)?.[1] ?? null;
    const texto = cuerpo ? textoPlano(cuerpo[1]) : '';
    const botones = [...p.matchAll(/<a\b[^>]*tgme_widget_message_inline_button[^>]*>/g)].map((m) => /href="(https?:\/\/[^"]+)"/.exec(m[0])?.[1]).filter(Boolean);
    const links = [...new Set([...[...(cuerpo?.[1] ?? '').matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]), ...botones].map(desescapar))]
      .filter((u) => !/^https?:\/\/(t\.me|telegram\.(me|org)|wa\.me|api\.whatsapp\.com)\//.test(u));
    // La foto del post o, si no tiene, la de la vista previa del link.
    const foto = /tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)/.exec(p) ?? /tgme_widget_message_video_thumb[^>]*background-image:url\('([^']+)'\)/.exec(p) ?? /link_preview_(?:right_)?image"[^>]*background-image:url\('([^']+)'\)/.exec(p);
    const imagen = foto ? foto[1].replace(/^\/\//, 'https://') : null;
    out.push({ canal, id: Number(post[2]), fecha, texto, links, imagen });
  }
  return out;
}

/** Cotizaciones y cripto: algunos canales las mezclan con las ofertas. */
const NO_OFERTA = /#precioscripto|cripto materos|mercado cripto|^\W*(cripto|d[oó]lar)\b/i;
/** Encabezados que se repiten en todos los posts y no dicen qué se vende. */
const TITULO_GENERICO = /ofert[oó]n detectado|error de precio o liquidaci[oó]n/i;

/** Mensaje -> oferta (o null si no parece una oferta: sin link ni precio). */
export function convertir(m, canalInfo) {
  if (!m.texto || (!m.links.length && leerPrecio(m.texto) === null)) return null;
  if (NO_OFERTA.test(m.texto)) return null;
  // Saca el pie automático de WordPress ("La entrada X se publicó primero en Y").
  const texto = sinContactos(m.texto).replace(/\n*La entrada [\s\S]*? se publicó primero en [^\n]*$/, '').trim();
  const nombreCanal = (canalInfo?.nombre ?? '').toLowerCase();
  const lineas = texto.split('\n').map((l) => l.trim()).filter(Boolean);
  const titulo = cortar(lineas.find((l) => !/^https?:\/\//.test(l) && l.length > 3 && l.toLowerCase() !== nombreCanal && !TITULO_GENERICO.test(l)) ?? lineas[0] ?? '');
  const post = `https://t.me/${m.canal}/${String(m.id).split('-')[0]}`;
  const url = m.links[0] ?? post;
  const precio = canalInfo?.cupones ? null : precioFinal(m.texto);
  return {
    id: `${m.canal}:${m.id}`,
    canal: m.canal,
    canalNombre: canalInfo?.nombre ?? m.canal,
    tema: canalInfo?.tema ?? 'otros',
    fecha: m.fecha,
    titulo,
    texto: [...texto].slice(0, 600).join(''),
    precio: precio?.monto ?? null,
    moneda: precio?.moneda ?? null,
    unPeso: precio?.moneda === 'ARS' && precio.monto <= 10,
    cupon: leerCupon(m.texto),
    conCupon: Boolean(canalInfo?.cupones) || leerCupon(m.texto) !== null,
    tienda: tiendaDe(m.links.join(' ')) ?? canalInfo?.tienda ?? tiendaDelTitulo(titulo),
    url,
    post,
    ...(m.imagen ? { imagen: m.imagen } : {}),
  };
}

const CDN = /^https:\/\/cdn\d*\.(?:telesco\.pe|cdn-telegram\.org|telegram-cdn\.org)\//;
const MAX_FOTO = 200_000;

/**
 * Baja las fotos que falten y las deja en `carpeta` para servirlas desde nuestra web. El nombre sale del
 * mensaje, porque la dirección que da Telegram cambia. La oferta guarda `foto` (archivo) y no la dirección.
 */
export async function bajarFotos(ofertas, carpeta, { log = () => {} } = {}) {
  await mkdir(carpeta, { recursive: true });
  const archivos = (await readdir(carpeta)).filter((f) => /^o-[0-9a-f]{10}\.(png|jpg|webp)$/.test(f));
  const hay = new Map();
  for (const f of archivos) if ((await stat(join(carpeta, f))).size > 0) hay.set(f.split('.')[0], f);
  const usadas = new Set(); let nuevas = 0; let fallas = 0;
  const pendientes = [...ofertas];
  const fin = Date.now() + 5 * 60_000;
  const obrero = async () => {
    for (let o = pendientes.shift(); o; o = pendientes.shift()) {
      const { imagen } = o; delete o.imagen;
      const base = `o-${createHash('sha1').update(o.id).digest('hex').slice(0, 10)}`;
      let archivo = hay.get(base);
      if (!archivo && imagen && CDN.test(imagen) && Date.now() < fin) {
        try {
          const r = await fetch(imagen, { headers: { 'User-Agent': UA }, redirect: 'error', signal: AbortSignal.timeout(15_000) });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const b = Buffer.from(await r.arrayBuffer()); const tipo = tipoImagen(b);
          if (!tipo || b.length > MAX_FOTO) throw new Error('no sirve');
          archivo = `${base}.${tipo}`;
          await writeFile(join(carpeta, `${archivo}.tmp`), b);
          await rename(join(carpeta, `${archivo}.tmp`), join(carpeta, archivo)); nuevas++;
        } catch { archivo = undefined; fallas++; }
        await esperar(150);
      }
      if (archivo) { o.foto = archivo; usadas.add(archivo); } else delete o.foto;
    }
  };
  await Promise.all([obrero(), obrero(), obrero()]);
  for (const f of archivos) if (!usadas.has(f)) await unlink(join(carpeta, f)).catch(() => {});
  log(`  fotos: ${usadas.size} (${nuevas} nuevas, ${fallas} que no se pudieron bajar)`);
}

async function getHTML(url) {
  for (let intento = 0; intento < 3; intento++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(20_000) });
      if (r.ok) return r.text();
      throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      if (intento === 2) throw e;
      await esperar(2000 * (intento + 1));
    }
  }
}

/** Lee un canal hacia atrás hasta `desde` (ISO), como mucho `maxPaginas` páginas de ~20 mensajes. */
export async function leerCanal(c, { desde, maxPaginas = 15, log = () => {} } = {}) {
  const ofertas = [];
  let antes = null;
  for (let pag = 0; pag < maxPaginas; pag++) {
    const html = await getHTML(`https://t.me/s/${c.id}${antes ? `?before=${antes}` : ''}`);
    const msgs = mensajesDesdeHtml(html, c.id);
    // Sin mensajes o sin textos en la primera página: Telegram cambió algo. Es un error, no "0 ofertas".
    if (!pag && !msgs.some((m) => m.texto)) throw new Error('la página no trae mensajes que se puedan leer');
    if (!msgs.length) { ofertas.parcial = true; break; }
    for (const m of msgs) if (!desde || (m.fecha && m.fecha >= desde)) {
      for (const parte of separarLista(m)) { const o = convertir(parte, c); if (o) ofertas.push(o); }
    }
    const masViejo = msgs.reduce((a, m) => (m.id < a.id ? m : a), msgs[0]);
    if (desde && masViejo.fecha && masViejo.fecha < desde) break;
    antes = masViejo.id;
    await esperar(1_000);
  }
  log(`  telegram ${c.id}: ${ofertas.length} ofertas`);
  return ofertas;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Hasta cuándo dice el mensaje que vale: "hasta el 27/12", "válido solo por hoy" -> 'YYYY-MM-DD' (o null). */
export function venceOferta({ texto = '', fecha, tema } = {}) {
  // En viajes las fechas suelen ser las del vuelo, no las de la oferta.
  if (tema === 'viajes' || Number.isNaN(Date.parse(fecha))) return null;
  const dia = hoyAR(new Date(fecha));
  const t = String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const m = /hasta (?:el |hoy |manana )(?:(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo) )?(\d{1,2})(?:\/(\d{1,2})(?:\/(\d{2,4}))?| de ([a-z]+))(?! ?(?:cuotas|%))/.exec(t);
  if (m) {
    const mes = m[2] ? Number(m[2]) : MESES.indexOf(m[4]?.replace('setiembre', 'septiembre')) + 1;
    const d = Number(m[1]);
    let anio = m[3] ? Number(m[3].padStart(4, '20')) : Number(dia.slice(0, 4));
    const iso = () => `${anio}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    // "hasta el 18/1" publicado en diciembre es del año que viene.
    if (!m[3] && Date.parse(dia) - Date.parse(iso()) > 180 * 86_400_000) anio++;
    const f = new Date(`${iso()}T12:00:00Z`);
    if (mes >= 1 && mes <= 12 && !Number.isNaN(+f) && f.getUTCDate() === d) return iso();
  }
  const horas = Number(/(?:vigente|valid[oa]|dura)[^.\n]{0,12} (\d{1,2}) ?(?:horas|hs)\b/.exec(t)?.[1]);
  if (horas) return hoyAR(new Date(Date.parse(fecha) + horas * 3_600_000));
  if (/hasta manana\b/.test(t)) return hoyAR(new Date(Date.parse(fecha) + 86_400_000));
  const semana = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'][diaSemana(dia) - 1];
  return new RegExp(`(?:solo|valid[oa]|vigen\\w+|vence)[^.\\n]{0,12} (?:por )?hoy\\b|(?:hasta|para) hoy\\b|para (?:esta (?:tarde|noche)|este ${semana})\\b`).test(t) ? dia : null;
}

/** Suma a cada oferta su vencimiento y lo que pide, y saca las que ya vencieron. */
export function prepararOfertas(lista, hoy = hoyAR()) {
  return lista.map((o) => {
    const vence = venceOferta(o);
    const pide = requisitos({ titulo: o.texto }).filter((r) => ['minimo', 'nuevos', 'online'].includes(r.tipo));
    return { ...o, ...(vence ? { vence } : {}), ...(pide.length ? { requisitos: pide } : {}) };
  }).filter((o) => !o.vence || o.vence >= hoy);
}

/** Las ofertas bien formadas de un ofertas.json, aunque el archivo esté roto. */
export const ofertasValidas = (d) => (Array.isArray(d?.ofertas) ? d.ofertas.filter((o) => o && typeof o.id === 'string' && typeof o.titulo === 'string') : []);

export async function actualizarOfertas({ archivo = 'data/ofertas.json', dias = 3, canales = CANALES, log = console.log } = {}) {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
  let previas = { ofertas: [], canales: {} };
  try {
    const d = JSON.parse(await readFile(archivo, 'utf8'));
    previas = { ofertas: ofertasValidas(d), canales: d?.canales ?? {} };
  } catch { /* primera vez o archivo cortado */ }
  const porId = new Map(previas.ofertas.filter((o) => o.fecha >= desde).map((o) => [o.id, o]));
  const estado = { ...previas.canales };
  for (const c of canales) {
    try {
      const nuevas = await leerCanal(c, { desde, log });
      // La lectura cubre toda la ventana: reemplaza lo que había del canal (incluye posts borrados o editados).
      if (!nuevas.parcial) for (const [id, o] of porId) if (o.canal === c.id) porId.delete(id);
      for (const o of nuevas) porId.set(o.id, o);
      estado[c.id] = { nombre: c.nombre, ok: true, cantidad: nuevas.length, ultimaLectura: new Date().toISOString() };
    } catch (e) {
      log(`  ✗ telegram ${c.id}: ${e.message}`);
      estado[c.id] = { ...(estado[c.id] ?? { nombre: c.nombre }), ok: false, error: e.message, ultimaLectura: new Date().toISOString() };
    }
  }
  // La más nueva primero; si un mismo título se publicó varias veces, queda solo la última.
  const vistos = new Set();
  const ofertas = [...porId.values()].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '')).filter((o) => {
    const clave = `${o.titulo.toLowerCase()}|${o.precio}|${o.cupon}|${o.url}`;
    return !vistos.has(clave) && vistos.add(clave);
  });
  await bajarFotos(ofertas, join(dirname(archivo), 'fotos'), { log });
  const datos = { actualizadoEl: new Date().toISOString(), ofertas, canales: estado };
  await writeFile(`${archivo}.tmp`, JSON.stringify(datos));
  await rename(`${archivo}.tmp`, archivo);
  log(`Ofertas de Telegram: ${ofertas.length} (últimos ${dias} días).`);
  return datos;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
  actualizarOfertas({ archivo: arg('--archivo', 'data/ofertas.json'), dias: Number(arg('--dias', 3)) })
    .catch((e) => { console.error(e); process.exit(1); });
}
