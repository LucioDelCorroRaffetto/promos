// Charla con el asistente desde la terminal, con las promos publicadas: lo usa Mandarin para tomarle examen.
//   node scripts/charlar.mjs < charlas.json   -> [{ bancos: ['galicia'], mensajes: ['quiero un mac', '¿y mañana?'] }]
// Devuelve por la salida las mismas charlas con lo que contestó.
import { crearAsistente as local } from '../src/asistente.js';
import { hoyAR } from '../src/texto.js';
import { textoPide } from '../src/tarjetas.js';

const SITIO = process.env.PROMOS_SITIO ?? 'https://luciodelcorroraffetto.github.io/promos/';
const json = async (ruta) => { const r = await fetch(new URL(ruta, SITIO), { signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error(`${ruta}: ${r.status}`); return r.json(); };
let entrada = '';
for await (const x of process.stdin) entrada += x;
const charlas = JSON.parse(entrada.replace(/^\uFEFF/, ''));
const [{ promos }, zonas] = await Promise.all([json('datos/promos.json'), json('datos/zonas.json')]);
// Lo que la promo publica además del tope: sin esto, quien corrige toma como inventados datos que sí están.
const topeYMas = (p) => {
  const mas = [p.descuentoPct || p.cuotas ? '' : `beneficio: ${p.titulo}`, p.tarjeta ? textoPide(p.tarjeta) : '', ...(p.requisitos ?? []).map((q) => q.texto)].filter(Boolean);
  return `${p.tope?.monto ? `${p.tope.monto}${p.tope.frecuencia ? ` ${p.tope.frecuencia}` : ''}` : p.avisoTope === 'sin' ? 'sin tope' : 'no informa'}${mas.length ? ` (${mas.join('; ')})` : ''}`;
};
const listas = new Map();
const traerLocales = (a) => { if (!listas.has(a)) listas.set(a, json(`datos/locales/${encodeURIComponent(a)}.json`)); return listas.get(a); };
const asistente = local(promos, zonas);
const hoy = hoyAR();
const salida = [];
for (const c of charlas) {
  let ctx = null;
  const turnos = [];
  for (const m of c.mensajes) {
    const t0 = Date.now();
    try {
      const r = await asistente.responder(m, ctx, { hoy, bancos: c.bancos ?? [], traerLocales });
      ctx = JSON.parse(JSON.stringify(r.ctx)); // igual que en la página, donde el contexto viaja entre hilos
      turnos.push({ dijo: m, ms: Date.now() - t0, texto: r.texto, promos: r.promos.map((p) => ({ comercio: p.comercio, banco: p.entidad, pct: p.descuentoPct, cuotas: p.cuotas, cuando: p.usarEl ?? null, hasta: p.hasta ?? null, tope: topeYMas(p) })), locales: r.locales?.lista?.slice(0, 5).map((l) => `${l.dir}, ${l.zona}`) ?? [], link: r.enlaces.length > 0, botones: r.chips.map((c) => c.texto ?? c) });
    } catch (e) { turnos.push({ dijo: m, ms: Date.now() - t0, error: String(e?.stack ?? e).slice(0, 400) }); }
  }
  salida.push({ ...c, turnos });
}
console.log(JSON.stringify({ hoy, promos: promos.length, charlas: salida }));
