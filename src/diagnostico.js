// Cuando un banco no se puede leer, dice por qué: guarda la última respuesta de error (sin pedir nada de más)
// y la clasifica, así el log y promos.json cuentan qué pasó y qué hay que hacer.
//   rechazo -> la página contesta, pero no a nosotros (401, 403, 429): suele ser un filtro por dirección de red
//   pais    -> solo atiende desde Argentina y la nube está en el exterior: se lee desde una PC (src/desde-pc.js)
//   caida   -> el servidor del banco anda mal (5xx)
//   red     -> no contesta o no se llega (corte, DNS, certificado, demora)
//   mudanza -> la dirección ya no existe (404, 410)
//   cambio  -> contesta bien, pero el lector no encontró lo que esperaba: hay que arreglar src/fuentes/<banco>.js

const TITULOS = {
  rechazo: 'el banco rechaza la conexión',
  pais: 'solo atiende desde Argentina',
  caida: 'el servidor del banco anda mal',
  red: 'no se pudo llegar a la página',
  mudanza: 'la dirección ya no existe',
  cambio: 'la página cambió o trajo algo inesperado',
};

/** Qué clase de falla es, a partir del mensaje de error del lector. */
export function clasificar(error = '') {
  const http = Number(/\bHTTP (\d{3})\b/.exec(error)?.[1]);
  if ([401, 403, 407, 429, 451].includes(http)) return 'rechazo';
  if (http >= 500) return 'caida';
  if (http === 404 || http === 410) return 'mudanza';
  if (!http && /fetch failed|timeout|timed out|aborted|terminated|ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|socket|certificate/i.test(error)) return 'red';
  return 'cambio';
}

/** ¿El banco dice que no atiende desde este país? */
export const esPorPais = (texto = '') => /(solo|únicamente|unicamente|exclusivamente|only)[^.]{0,40}\b(desde|en|from|in|within)\s+(la\s+)?(rep[úu]blica\s+)?argentina|not available in your (country|region)|no (est[áa] )?disponible (en|desde) (tu|su) (pa[ií]s|regi[óo]n)/i.test(texto);

/** El texto de una página de error, corto, sin código y sin direcciones IP. */
export const resumirPagina = (html = '') => String(html)
  .replace(/<(script|style)[\s\S]*?(<\/\1>|$)/gi, ' ').replace(/<[^>]*>/g, ' ')
  .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '[ip]').replace(/\b[0-9a-f]{0,4}(:[0-9a-f]{0,4}){4,7}\b/gi, '[ip]')
  .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);

const CABECERAS = ['server', 'via', 'x-cache', 'cf-ray', 'cf-mitigated', 'x-amzn-waf-action', 'x-azure-ref', 'x-iinfo', 'x-sucuri-id', 'retry-after', 'content-type'];

/** Envuelve fetch para recordar la última respuesta de error. No cambia ni repite ningún pedido. */
export function espiar(original) {
  let ultima = null;
  const fetch = async (...a) => {
    const res = await original(...a);
    if (!res.ok) {
      ultima = { status: res.status, cabeceras: Object.fromEntries(CABECERAS.filter((c) => res.headers.get(c)).map((c) => [c, res.headers.get(c).slice(0, 80)])) };
      try { ultima.pagina = resumirPagina(await res.clone().text()); } catch { /* sin cuerpo */ }
    }
    return res;
  };
  return { fetch, olvidar: () => { ultima = null; }, ultima: () => ultima };
}

/** @returns {{tipo: string, texto: string}} */
export function diagnosticar(error, respuesta = null) {
  // La respuesta guardada solo sirve si es la misma falla que hizo rendirse al lector.
  const misma = respuesta && String(error).includes(`HTTP ${respuesta.status}`);
  let tipo = clasificar(error);
  if (misma && tipo === 'rechazo' && esPorPais(respuesta.pagina)) tipo = 'pais';
  // Un 404 del servidor de aplicaciones, no de la página: el servicio está apagado (BBVA, en su mantenimiento de madrugada).
  if (misma && tipo === 'mudanza' && /SRVE0255E|has not been defined|no healthy upstream|default backend/i.test(respuesta.pagina ?? '')) tipo = 'caida';
  const datos = misma ? [Object.entries(respuesta.cabeceras).map(([k, v]) => `${k}=${v}`).join(', '), respuesta.pagina && `"${respuesta.pagina}"`].filter(Boolean).join(' · ') : '';
  return { tipo, texto: TITULOS[tipo] + (datos ? ` (${datos})` : '') };
}
