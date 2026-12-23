// Cliente HTTP educado: se identifica, respeta pausas entre pedidos y reintenta poco.

const UA = 'PromosAR/0.1 (lector personal de promociones publicas; uso no comercial)';

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getJSON(url, { headers = {}, reintentos = 2, timeoutMs = 20000 } = {}) {
  let ultimoError;
  for (let intento = 0; intento <= reintentos; intento++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
      const texto = await res.text();
      try {
        return JSON.parse(texto);
      } catch {
        throw new Error(`Respuesta no-JSON en ${url}: ${texto.slice(0, 120)}`);
      }
    } catch (e) {
      ultimoError = e;
      if (intento < reintentos) await esperar(2000 * (intento + 1));
    }
  }
  throw ultimoError;
}
