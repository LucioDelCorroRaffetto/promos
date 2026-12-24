// Mezcla lo que leímos de una fuente con lo que ya teníamos:
//   - nuevas       -> se agregan
//   - cambiaron    -> se corrigen (y se anota qué campo cambió)
//   - vencidas     -> se borran
//   - desaparecidas de la fuente (lectura completa) -> se borran
// Si una fuente falla, sus promos viejas quedan como estaban (solo se borran las vencidas).
import { huella, camposCambiados } from './modelo.js';

/**
 * @param {any[]} actuales  promos guardadas (todas las fuentes)
 * @param {string} fuente   id de la fuente que se actualizó
 * @param {any[]|null} leidas promos leídas ahora (null = la fuente falló)
 * @param {{hoy: string, ahora: string, completa?: boolean}} op
 */
export function sincronizar(actuales, fuente, leidas, { hoy, ahora, completa = true }) {
  const cambios = { nuevas: [], corregidas: [], completadas: [], borradas: [], vencidas: [], sospechosa: false };
  const deOtras = actuales.filter((p) => p.fuente !== fuente);
  const previas = new Map(actuales.filter((p) => p.fuente === fuente).map((p) => [p.id, p]));
  const vencida = (p) => p.hasta && p.hasta < hoy;
  const resultado = [];

  if (leidas == null) {
    for (const p of previas.values()) {
      if (vencida(p)) cambios.vencidas.push(p.id);
      else resultado.push(p);
    }
    return { promos: [...deOtras, ...resultado], cambios };
  }

  // Guardia anti-vaciado: si una lectura "completa" trae menos de la mitad de las promos vigentes
  // que había, lo más probable es que el banco cambió su página y el lector lee mal. En ese caso
  // agregamos y corregimos lo que vino, pero no borramos nada.
  const vigentesAntes = [...previas.values()].filter((p) => !vencida(p)).length;
  if (completa && vigentesAntes >= 20 && new Set(leidas.map((p) => p.id)).size < vigentesAntes * 0.5) {
    cambios.sospechosa = true;
    completa = false;
  }

  const vistas = new Set();
  for (const nueva of leidas) {
    if (vistas.has(nueva.id)) continue; // la fuente a veces repite
    vistas.add(nueva.id);
    if (vencida(nueva)) {
      if (previas.has(nueva.id)) cambios.vencidas.push(nueva.id);
      continue;
    }
    const h = huella(nueva);
    const vieja = previas.get(nueva.id);
    if (!vieja) {
      resultado.push({ ...nueva, huella: h, creadaEl: ahora, verificadaEl: ahora });
      cambios.nuevas.push(nueva.id);
    } else if (vieja.huella !== h) {
      resultado.push({ ...nueva, huella: h, creadaEl: vieja.creadaEl, verificadaEl: ahora });
      // Si recién ahora tenemos el detalle (tope, inicio...), no es una corrección del banco.
      if (nueva.meta?.detalle && !vieja.meta?.detalle) cambios.completadas.push(nueva.id);
      else cambios.corregidas.push({ id: nueva.id, campos: camposCambiados(vieja, nueva) });
    } else {
      // Sin cambios importantes: refrescamos lo demás (url, meta) y la fecha de verificación.
      resultado.push({ ...nueva, huella: h, creadaEl: vieja.creadaEl, verificadaEl: ahora });
    }
  }

  for (const [id, vieja] of previas) {
    if (vistas.has(id)) continue;
    if (vencida(vieja)) cambios.vencidas.push(id);
    // Con la guardia activa se guardan, pero no para siempre: a la semana sin aparecer, se van.
    else if (completa || (cambios.sospechosa && vieja.verificadaEl && Date.parse(ahora) - Date.parse(vieja.verificadaEl) > 7 * 86_400_000)) cambios.borradas.push(id);
    else resultado.push(vieja); // lectura parcial: no sabemos si sigue, la dejamos
  }

  return { promos: [...deOtras, ...resultado], cambios };
}
