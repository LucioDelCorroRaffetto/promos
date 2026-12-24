#!/usr/bin/env node
// Ofertas de canales PÚBLICOS de Telegram (vista web t.me/s/<canal>, sin login).
// No son promos bancarias: van a data/ofertas.json y a la pestaña "Ofertas" de la web.
//   node src/ofertas.js [--dias 3] [--archivo data/ofertas.json]
import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { esperar } from './fuentes/http.js';

const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

/** Canales públicos que se leen. Para sumar uno: agregalo acá (usuario de t.me). */
export const CANALES = [
  { id: 'promocionesaereas', nombre: 'Promociones Aéreas en Argentina', tema: 'viajes' },
];

const ENTIDADES_HTML = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#33;': '!', '&#036;': '$', '&nbsp;': ' ' };
const desescapar = (s) => s.replace(/&(amp|lt|gt|quot|#39|#33|#036|nbsp);/g, (m) => ENTIDADES_HTML[m] ?? m)
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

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
  const m = /(U\$[DS]|USD|US\$|\$|ARS)\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?(?!\s*%)/i.exec(texto);
  if (!m) return null;
  return { monto: Number(m[2].replace(/\./g, '')), moneda: /u/i.test(m[1]) ? 'USD' : 'ARS' };
}

/** "CUPÓN: MELI20", "cupon MELI20", "código: XYZ" -> 'MELI20' */
export function leerCupon(texto = '') {
  const m = /(?:cup[oó]n|c[oó]digo)\s*[:\-–]?\s*([A-Z0-9][A-Z0-9_-]{3,24})\b/i.exec(texto);
  if (!m) return null;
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

/** Página t.me/s/<canal> -> mensajes [{ id, fecha, texto, links, imagen }] */
export function mensajesDesdeHtml(html, canal) {
  const out = [];
  const partes = html.split('tgme_widget_message_wrap').slice(1);
  for (const p of partes) {
    const post = /data-post="([^"/]+)\/(\d+)"/.exec(p);
    if (!post) continue;
    const cuerpo = /<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(p);
    const fecha = /<time[^>]*datetime="([^"]+)"/.exec(p)?.[1] ?? null;
    const texto = cuerpo ? textoPlano(cuerpo[1]) : '';
    const links = [...new Set([...(cuerpo?.[1] ?? '').matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => desescapar(m[1])))]
      .filter((u) => !/^https?:\/\/(t\.me|telegram\.(me|org))\//.test(u));
    const imagen = /tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)/.exec(p)?.[1] ?? null;
    out.push({ canal, id: Number(post[2]), fecha, texto, links, imagen });
  }
  return out;
}

/** Mensaje -> oferta (o null si no parece una oferta: sin link ni precio). */
export function convertir(m, canalInfo) {
  if (!m.texto || (!m.links.length && leerPrecio(m.texto) === null)) return null;
  // Saca el pie automático de WordPress ("La entrada X se publicó primero en Y").
  const texto = m.texto.replace(/\n*La entrada [\s\S]*? se publicó primero en [^\n]*$/, '').trim();
  const nombreCanal = (canalInfo?.nombre ?? '').toLowerCase();
  const lineas = texto.split('\n').map((l) => l.trim()).filter(Boolean);
  const titulo = (lineas.find((l) => !/^https?:\/\//.test(l) && l.length > 3 && l.toLowerCase() !== nombreCanal) ?? lineas[0] ?? '').slice(0, 140);
  const url = m.links[0] ?? `https://t.me/${m.canal}/${m.id}`;
  const precio = leerPrecio(m.texto);
  return {
    id: `${m.canal}:${m.id}`,
    canal: m.canal,
    canalNombre: canalInfo?.nombre ?? m.canal,
    tema: canalInfo?.tema ?? 'otros',
    fecha: m.fecha,
    titulo,
    texto: texto.slice(0, 600),
    precio: precio?.monto ?? null,
    moneda: precio?.moneda ?? null,
    unPeso: precio?.moneda === 'ARS' && precio.monto <= 10,
    cupon: leerCupon(m.texto),
    tienda: tiendaDe(m.links.join(' ')),
    url,
    post: `https://t.me/${m.canal}/${m.id}`,
  };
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
    if (!msgs.length) break;
    for (const m of msgs) if (!desde || (m.fecha && m.fecha >= desde)) { const o = convertir(m, c); if (o) ofertas.push(o); }
    const masViejo = msgs.reduce((a, m) => (m.id < a.id ? m : a), msgs[0]);
    if (desde && masViejo.fecha && masViejo.fecha < desde) break;
    antes = masViejo.id;
    await esperar(1_000);
  }
  log(`  telegram ${c.id}: ${ofertas.length} ofertas`);
  return ofertas;
}

export async function actualizarOfertas({ archivo = 'data/ofertas.json', dias = 3, canales = CANALES, log = console.log } = {}) {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
  let previas = { ofertas: [], canales: {} };
  try { previas = JSON.parse(await readFile(archivo, 'utf8')); } catch { /* primera vez */ }
  const porId = new Map(previas.ofertas.filter((o) => o.fecha >= desde).map((o) => [o.id, o]));
  const estado = { ...previas.canales };
  for (const c of canales) {
    try {
      const nuevas = await leerCanal(c, { desde, log });
      for (const o of nuevas) porId.set(o.id, o);
      estado[c.id] = { nombre: c.nombre, ok: true, cantidad: nuevas.length, ultimaLectura: new Date().toISOString() };
    } catch (e) {
      log(`  ✗ telegram ${c.id}: ${e.message}`);
      estado[c.id] = { ...(estado[c.id] ?? { nombre: c.nombre }), ok: false, error: e.message, ultimaLectura: new Date().toISOString() };
    }
  }
  const ofertas = [...porId.values()].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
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
