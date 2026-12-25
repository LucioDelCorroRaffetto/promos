// Lectura de textos de promo: "20% de ahorro y hasta 6 cuotas sin interés".

export function leerPorcentaje(texto = '') {
  const m = /(\d{1,3})\s*%/.exec(texto);
  return m ? Number(m[1]) : null;
}

export function leerCuotas(texto = '') {
  const m = /(\d{1,2})\s*(?:cuotas|csi\b)/i.exec(texto);
  return m ? Number(m[1]) : null;
}

/** Saca del título el "20% y 6 cuotas" para quedarse con el comercio. */
export function limpiarComercio(titulo = '') {
  return titulo
    .replace(/&amp;/g, '&')
    .replace(/\s+(qr\s+modo\s+)?\d{1,3}\s*%.*$/i, '')
    .replace(/\s+\d{1,2}\s*cuotas.*$/i, '')
    .replace(/\s+(qr\s+modo|nfc)\s*$/i, '')
    .trim();
}

export const montoONull = (v) => {
  const n = Number(String(v ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};
