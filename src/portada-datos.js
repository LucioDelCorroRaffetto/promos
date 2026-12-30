// Elige qué promos van a la portada. Corre al construir la web (o al leer los datos en el servidor):
// así la página muestra ofertas con un archivo chico, sin esperar la lista completa.
import { marcaDe } from '../public/marcas.js';
import { leerCondiciones } from '../public/topes.js';
import { compacto, diaSemana, hoyAR } from './texto.js';
import { RESTRICTIVOS } from './requisitos.js';
import { candidatasSemana } from './semana.js';
import { ENTIDADES } from './modelo.js';

/** Son muchos y los tiene poca gente: en la portada va menos de cada uno, para que siga abriendo rápido. */
const CLUBES = new Set(ENTIDADES.filter((e) => e.tipo === 'club').map((e) => e.id));

/** Clubes de una sola provincia: no encabezan la portada de todo el país. */
const REGIONALES = new Set(['clublavoz', 'clublagaceta', 'clubeldia']);

/** Puntos de interés: marca conocida, en cuántos bancos aparece, descuento, cuotas y tope. */
export function puntuar(p, bancosDelComercio = 1) {
  const pct = p.descuentoPct ?? 0;
  return Math.round(
    (marcaDe(p.comercio) ? 34 : 0) + Math.min(bancosDelComercio, 12) * 1.5 +
    (pct > 60 ? 15 : pct) + (pct ? 0 : Math.min(p.cuotas ?? 0, 18) * 0.8) +
    Math.min((p.tope?.monto ?? 0) / 2500, 10) - ((p.comercio ?? '').length > 30 ? 12 : 0) -
    (/adherid|seleccionad|subsidiad/i.test(p.comercio ?? '') ? 20 : 0) - (!pct && !p.cuotas ? 25 : 0) -
    (p.requisitos?.some((r) => RESTRICTIVOS.has(r.tipo)) ? 15 : 0) - (REGIONALES.has(p.entidad) ? 30 : 0));
}

/** Las mejores de cada rubro y banco para cada uno de los próximos 7 días, con sus `pts`. */
export function candidatasPortada(promos, { hoy = hoyAR(), porGrupo = 6 } = {}) {
  const bancos = new Map();
  for (const p of promos) { const c = compacto(p.comercio); (bancos.get(c) ?? bancos.set(c, new Set()).get(c)).add(p.entidad); }
  const con = promos.map((p) => ({ p, c: compacto(p.comercio), pts: puntuar(p, bancos.get(compacto(p.comercio)).size) })).sort((a, b) => b.pts - a.pts);
  const elegidas = new Map();
  for (let d = 0; d < 7; d++) {
    const fecha = new Date(Date.parse(`${hoy}T12:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
    const dia = diaSemana(fecha);
    const grupos = new Map();
    for (const x of con) {
      const { p } = x;
      if ((p.desde && p.desde > fecha) || (p.hasta && p.hasta < fecha) || (p.dias?.length && !p.dias.includes(dia))) continue;
      const k = `${p.rubro}|${p.entidad}`;
      const g = grupos.get(k) ?? grupos.set(k, new Set()).get(k);
      if (g.size >= (CLUBES.has(p.entidad) ? Math.min(2, porGrupo) : porGrupo) || g.has(x.c)) continue;
      g.add(x.c); elegidas.set(p.id, x);
    }
  }
  // Sin la letra chica no se sabe si no tiene tope o si el banco no lo informa: queda anotado.
  const sinTope = (p) => p.descuentoPct > 0 && !p.tope && (p.avisoTope ?? leerCondiciones(p).avisoTope) === 'sin';
  const conDatos = ({ p, pts }) => ({ ...p, pts, ...(marcaDe(p.comercio) ? { marca: marcaDe(p.comercio).texto } : {}), ...(sinTope(p) ? { sinTope: true } : {}) });
  // "Mi semana" necesita además lo mejor de cada banco para las compras habituales.
  const semana = candidatasSemana(con.filter(({ p }) => p.descuentoPct).map(conDatos), hoy);
  for (const x of con) if (semana.has(x.p.id)) elegidas.set(x.p.id, x);
  return [...elegidas.values()].map(conDatos);
}
