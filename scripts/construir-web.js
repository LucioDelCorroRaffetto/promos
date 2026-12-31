#!/usr/bin/env node
// Arma la versión estática de la web (sin servidor) en sitio/, para GitHub Pages u otro hosting gratis.
// La búsqueda corre en el navegador con el mismo código que el servidor (src/consulta.js).
//   node scripts/construir-web.js [archivo de datos]   (por defecto data/promos.json)
import { cp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENTIDADES, RUBROS } from '../src/modelo.js';
import { FUENTES } from '../src/fuentes/index.js';
import { candidatasPortada } from '../src/portada-datos.js';
import { ofertasValidas, prepararOfertas } from '../src/ofertas.js';
import { requisitos } from '../src/requisitos.js';
import { tarjetaQuePide } from '../src/tarjetas.js';
import { marcaDe } from '../public/marcas.js';
import { idEstable } from '../public/historial.js';
import { leerCondiciones } from '../public/topes.js';
import { hoyAR, nombreLimpio, sinCss, ultimoDia } from '../src/texto.js';
import { asignador, cargarIndice, CARPETA } from '../src/logos.js';
import { cargarLocales, claveLocales } from '../src/locales.js';
import { armarCercanos, armarLugares, sanear } from '../src/zonas.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITIO = join(RAIZ, 'sitio');
const archivo = process.argv[2] ?? join(RAIZ, 'data', 'promos.json');

const datos = JSON.parse(await readFile(archivo, 'utf8')); // si falta el archivo, falla: nunca publicar vacío
const nombreOriginal = new Map(); // las listas de locales se guardaron con el nombre como vino
for (const p of datos.promos) { nombreOriginal.set(p, p.comercio); p.id = idEstable(p); p.comercio = sinCss(nombreLimpio(p.comercio)); } // códigos viejos de Naranja X y nombres rotos

await rm(SITIO, { recursive: true, force: true });
await cp(join(RAIZ, 'public'), SITIO, { recursive: true });
await mkdir(join(SITIO, 'js'), { recursive: true });
await mkdir(join(SITIO, 'datos'), { recursive: true });

// Código del buscador para el navegador (modelo.js usa node:crypto, así que va solo el catálogo).
await cp(join(RAIZ, 'src', 'texto.js'), join(SITIO, 'js', 'texto.js'));
for (const f of ['consulta.js', 'portada.js', 'asistente.js', 'zonas.js', 'requisitos.js', 'semana.js', 'tarjetas.js']) await cp(join(RAIZ, 'src', f), join(SITIO, 'js', f));
await cp(join(RAIZ, 'src', 'buscador-web.js'), join(SITIO, 'js', 'buscador.js'));
// La página de cada comercio usa un módulo de public/, que en el sitio queda un nivel más arriba.
const comercio = await readFile(join(RAIZ, 'src', 'comercio.js'), 'utf8');
if (!comercio.includes("'../public/nombres.js'")) throw new Error('comercio.js: no se encontró la importación de nombres.js');
await writeFile(join(SITIO, 'js', 'comercio.js'), comercio.replace("'../public/nombres.js'", "'../nombres.js'"));
// Marca la página como estática: no prueba la API y muestra la portada enseguida.
const html = await readFile(join(SITIO, 'index.html'), 'utf8');
await writeFile(join(SITIO, 'index.html'), html.replace('<html lang="es-AR"', '<html lang="es-AR" data-estatico')
  // Todo lo del arranque se pide a la vez, sin esperar a que cada archivo nombre al siguiente.
  .replace('</head>', `${['portada', 'semana', 'requisitos', 'consulta', 'tarjetas', 'texto', 'modelo'].map((f) => `  <link rel="modulepreload" href="js/${f}.js">\n`).join('')}${['catalogos', 'portada'].map((f) => `  <link rel="preload" as="fetch" crossorigin href="datos/${f}.json">\n`).join('')}</head>`));
await writeFile(join(SITIO, 'js', 'modelo.js'),
  `// Generado por scripts/construir-web.js\nexport const ENTIDADES = ${JSON.stringify(ENTIDADES)};\nexport const RUBROS = ${JSON.stringify(RUBROS)};\n`);

// Configuración de Firebase: en la nube sale de un secreto del repo; en la PC, de firebase.local.json (fuera de git).
const firebase = process.env.FIREBASE_CONFIG || await readFile(join(RAIZ, 'firebase.local.json'), 'utf8').catch(() => '');
if (firebase.trim()) {
  const { apiKey, authDomain, projectId, appId } = JSON.parse(firebase);
  if (![apiKey, authDomain, projectId, appId].every((x) => /^[\w.:-]+$/.test(x ?? ''))) throw new Error('FIREBASE_CONFIG incompleta');
  const cuenta = await readFile(join(SITIO, 'cuenta.js'), 'utf8');
  if (!cuenta.includes('const CONFIG = null;')) throw new Error('cuenta.js: no se encontró dónde va la configuración');
  await writeFile(join(SITIO, 'cuenta.js'), cuenta.replace('const CONFIG = null;', () => `const CONFIG = ${JSON.stringify({ apiKey, authDomain, projectId, appId })};`));
} else if (process.env.CI) throw new Error('Falta el secreto FIREBASE_CONFIG: la web saldría sin inicio de sesión');

// Avisos al celular: sin la clave pública (variable VAPID_PUBLICA) esa parte del perfil no aparece.
const vapid = process.env.VAPID_PUBLICA?.trim();
if (vapid) {
  if (!/^B[A-Za-z0-9_-]{86}$/.test(vapid)) throw new Error('VAPID_PUBLICA mal escrita');
  const avisos = await readFile(join(SITIO, 'avisos.js'), 'utf8');
  if (!avisos.includes('const CLAVE = null;')) throw new Error('avisos.js: no se encontró dónde va la clave pública');
  await writeFile(join(SITIO, 'avisos.js'), avisos.replace('const CLAVE = null;', `const CLAVE = '${vapid}';`));
}

// Promos livianas: sin campos internos; de meta solo lo que usa la búsqueda (bancos de MODO).
const hoy = hoyAR(); // en hora argentina: de noche, en UTC ya es mañana
// Logos ya bajados por src/logos.js: cada promo lleva solo el nombre del archivo.
const logoDe = asignador(datos.promos, await cargarIndice());
// Locales adheridos: cada lista va en su archivo y se baja solo si alguien la pide.
const leidos = await cargarLocales(join(dirname(archivo), 'locales.json'));
const locales = new Map();
function localesDe(p) {
  const a = claveLocales({ ...p, comercio: nombreOriginal.get(p) ?? p.comercio });
  const l = a && (p.entidad === 'ciudad' ? p.meta.locales : leidos[a]?.l);
  if (!l?.length) return null;
  locales.set(a, l);
  return { a, n: l.length };
}
const promos = datos.promos
  .filter((p) => !p.hasta || ultimoDia(p) >= hoy)
  .map((p) => { const logo = logoDe(p); const pide = requisitos(p); const loc = localesDe(p); const tarjeta = tarjetaQuePide(p); return { ...p, ...(tarjeta ? { tarjeta } : {}), ...leerCondiciones(p), ...(loc ? { locales: loc } : {}), condiciones: sinCss(p.condiciones), ...(pide.length ? { requisitos: pide } : {}), ...(logo ? { logo } : {}) }; })
  .map(({ meta, huella, creadaEl, verificadaEl, fuente, condiciones, ...p }) => ({
    ...p,
    titulo: sinCss(p.titulo),
    ...(condiciones ? { condiciones: condiciones.length > 400 ? `${condiciones.slice(0, 400)}…` : condiciones } : {}),
    ...(meta?.bancos?.length ? { meta: { bancos: meta.bancos } } : {}),
  }));
await writeFile(join(SITIO, 'datos', 'promos.json'), JSON.stringify({ promos }));
await mkdir(join(SITIO, 'datos', 'locales'), { recursive: true });
// Sin las coordenadas de relleno: si no, "cerca mío" mostraba direcciones que no existen.
const limpios = sanear(locales);
await writeFile(join(SITIO, 'datos', 'lugares.json'), JSON.stringify(armarLugares(limpios)));
await writeFile(join(SITIO, 'datos', 'cercanos.json'), JSON.stringify(armarCercanos(limpios)));
for (const [a, l] of limpios) await writeFile(join(SITIO, 'datos', 'locales', `${a}.json`), JSON.stringify(l));
// Barrios y localidades que el asistente reconoce.
const zonas = [...new Set([...locales.values()].flat().flatMap((x) => [x[1], x[2]]).filter((z) => z && z.length > 2 && !/\d/.test(z)))].sort();
await writeFile(join(SITIO, 'datos', 'zonas.json'), JSON.stringify(zonas));
await mkdir(join(SITIO, 'logos'), { recursive: true });
const usados = new Set(promos.map((p) => p.logo).filter(Boolean));
for (const f of usados) await cp(join(CARPETA, f), join(SITIO, 'logos', f));
// Portada: pocas promos y sin letra chica (el detalle la toma de la lista completa).
const portada = candidatasPortada(promos).map(({ condiciones, ...p }) => p);
await writeFile(join(SITIO, 'datos', 'portada.json'), JSON.stringify({ promos: portada }));
const conPromos = new Set(promos.map((p) => p.entidad)); // Mercado Pago no tiene página propia, pero sí promos de los súper
await writeFile(join(SITIO, 'datos', 'catalogos.json'), JSON.stringify({
  entidades: ENTIDADES.map((e) => ({ ...e, fuente: e.id in FUENTES || conPromos.has(e.id) })),
  rubros: RUBROS.map(({ claves, ...r }) => r),
  fuentes: Object.fromEntries(Object.entries(datos.fuentes ?? {}).map(([id, { apariciones, ...f }]) => [id, f])),
  actualizadoEl: datos.actualizadoEl ?? null,
  total: promos.length,
}));
// Ofertas de Telegram (si se leyeron).
const leidas = await readFile(join(dirname(archivo), 'ofertas.json'), 'utf8').then(JSON.parse).catch(() => null);
const ofertas = { ...leidas, ofertas: prepararOfertas(ofertasValidas(leidas), hoy) };
await mkdir(join(SITIO, 'fotos'), { recursive: true });
for (const o of ofertas.ofertas) {
  const { foto } = o;
  // Sin foto pero con tienda conocida: el logo de la tienda.
  const logo = !foto && marcaDe(o.tienda) && logoDe({ comercio: o.tienda });
  if (logo) { o.logo = logo; await cp(join(CARPETA, logo), join(SITIO, 'logos', logo)).catch(() => {}); }
  if (/^o-[0-9a-f]{10}\.(png|jpg|webp)$/.test(foto ?? '')) await cp(join(dirname(archivo), 'fotos', foto), join(SITIO, 'fotos', foto)).catch(() => { delete o.foto; });
}
await writeFile(join(SITIO, 'datos', 'ofertas.json'), JSON.stringify(ofertas));
// Para que abra sin conexión desde la primera visita: el buscador y la portada también se guardan al instalar.
const sw = await readFile(join(SITIO, 'sw.js'), 'utf8');
const conDatos = sw.replace("'manifest.json']", "'manifest.json', 'js/texto.js', 'js/modelo.js', 'js/consulta.js', 'js/portada.js', 'js/buscador.js', 'js/asistente.js', 'js/zonas.js', 'js/requisitos.js', 'js/comercio.js', 'js/semana.js', 'js/tarjetas.js', 'datos/zonas.json', 'datos/catalogos.json', 'datos/portada.json']");
if (conDatos === sw) throw new Error('sw.js: la lista tiene que terminar en manifest.json (si no, sin conexión no hay promos)');
if (conDatos === sw) throw new Error('sw.js: no se encontró la lista de archivos');
await writeFile(join(SITIO, 'sw.js'), conDatos);
// GitHub Pages no debe procesar el sitio con Jekyll.
await writeFile(join(SITIO, '.nojekyll'), '');

console.log(`Sitio listo en ${SITIO}: ${promos.length} promos, ${portada.length} en la portada, ${usados.size} logos, ${locales.size} listas de locales.`);
