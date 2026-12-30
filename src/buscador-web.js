// Web Worker: baja la lista completa (~26 MB abierta) y busca sin trabar la página.
// En el sitio publicado es js/buscador.js (lo copia scripts/construir-web.js).
import { buscar, porIds } from './consulta.js';
import { crearAsistente } from './asistente.js';
import { promosCerca } from './zonas.js';
import { comerciosQueCoinciden, paginaComercio } from './comercio.js';

let lista = null;
const cargar = () => (lista ??= fetch('../datos/promos.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => d.promos).catch((e) => { lista = null; throw e; }));

// El asistente arma su índice la primera vez que se le pregunta algo.
let asistente = null;
const json = (ruta) => fetch(ruta).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
const conAsistente = () => (asistente ??= Promise.all([cargar(), json('../datos/zonas.json').catch(() => [])]).then(([promos, zonas]) => crearAsistente(promos, zonas)).catch((e) => { asistente = null; throw e; }));
const traerLocales = (a) => json(`../datos/locales/${encodeURIComponent(a)}.json`);

let cercanos = null;
const conCercanos = () => (cercanos ??= json('../datos/cercanos.json').catch((e) => { cercanos = null; throw e; }));

const TAREAS = {
  cerca: async (op) => { const [promos, c] = await Promise.all([cargar(), conCercanos()]); return promosCerca(promos, c, op); },
  preguntar: async ({ texto, ctx, op }) => (await conAsistente()).responder(texto, ctx, { ...op, traerLocales }),
  buscar: async (op) => { const l = await cargar(); return { ...buscar(l, op), comercios: comerciosQueCoinciden(l, op) }; },
  comercio: async (op) => paginaComercio(await cargar(), op),
  porIds: async (op) => porIds(await cargar(), op),
  letraChica: async (id) => (await cargar()).find((p) => p.id === id)?.condiciones ?? null,
  // Deja los textos ya normalizados: la primera búsqueda sale igual de rápido que las demás.
  preparar: async () => { buscar(await cargar(), { q: 'preparar', limite: 1 }); },
  soltar: async () => { lista = null; asistente = null; cercanos = null; }, // la próxima vez se bajan los datos nuevos
};

self.onmessage = async ({ data: { n, tarea, dato } }) => {
  try { self.postMessage({ n, r: await TAREAS[tarea](dato) }); }
  catch { self.postMessage({ n, error: true }); }
};
