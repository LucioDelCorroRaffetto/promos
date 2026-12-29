// Un mismo comercio, escrito distinto en cada banco: "Mc Donald´s" y "McDonald's", "Coto Digital" y "COTO".
// Solo junta lo seguro. "Nikel Shoes" no es Nike, "Shell Mosconi" es una estación y "Puma Energy" no es Puma.
import { marcaExacta } from './marcas.js';

const plano = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9&]+/g, ' ').trim();
const junto = (s) => plano(s).replace(/ /g, '');

// Palabras que acompañan a una marca conocida sin convertirla en otro comercio.
const ACOMPANAN = new Set('online on line web digital app tienda tiendas oficial shop store argentina supermercado supermercados hipermercado hipermercados hiper market express maxi grupo sucursales combustible combustibles boxes coffee helados helado heladeria heladerias electro jubilados nfc com ar sa srl y'.split(' '));
// Sin tapa propia en marcas.js, pero aparecen en promos compartidas ("Farmacity, Simplicity, Get The Look").
const OTRAS = new Map([['simplicity', 'Simplicity'], ['getthelook', 'Get The Look']]);

// "Comercios adheridos", "Supermercados": no es un lugar, así que no tiene página.
const GENERICO = /\b(?:adherid|seleccionad)[oa]s?\b|^(?:todos los |todas las |otros |otras )?(?:comercios?|marcas|rubros?|locales|tiendas|varios|supermercados?|farmacias?|perfumerias?|gastronomia|gastronomicos|restaurantes?|indumentaria|librerias?|universidades|bodegas|shoppings?|combustibles?|estaciones de servicio|viajes|turismo|hogar|electro|entretenimiento|cines teatros y espectaculos|transporte subtes colectivos y peajes)(?: varios)?$|^comercios (?:de|que|gastronomicos|vecinos|universitarios)\b/;

/** { clave, nombre } de una marca conocida, sola o con palabras que la acompañan; o null. */
function marca(texto) {
  const p = plano(texto).split(' ').filter(Boolean);
  const conocida = (c) => { const m = marcaExacta(c)?.texto ?? OTRAS.get(c); return m ? { clave: junto(m), nombre: m } : null; };
  // Se sacan de a una de las puntas: primero el nombre entero ("Puma Energy" antes que "Puma").
  for (let largo = p.length; largo; largo--) for (let i = 0; i + largo <= p.length; i++) {
    const m = conocida(p.slice(i, i + largo).join(''));
    if (m && [...p.slice(0, i), ...p.slice(i + largo)].every((w) => ACOMPANAN.has(w))) return m;
  }
  return null;
}

const guardados = new Map();
/**
 * Comercios de los que habla un nombre: casi siempre uno; varios si es una lista de marcas; [] si es genérico.
 * @returns {{clave: string, nombre: string|null}[]} nombre: solo si es una marca conocida
 */
export function comerciosDe(comercio) {
  const texto = String(comercio ?? '');
  let r = guardados.get(texto);
  if (!r) { if (guardados.size > 60_000) guardados.clear(); guardados.set(texto, r = calcular(texto)); }
  return r;
}
function calcular(texto) {
  const t = plano(texto);
  if (!t || GENERICO.test(t)) return [];
  const entera = marca(texto);
  if (entera) return [entera];
  // "Farmacity - Riestra": una sucursal o campaña de la marca. La marca tiene que ir adelante.
  const sucursal = /^(.+?)\s+-\s+/.exec(texto);
  const madre = sucursal && marca(sucursal[1]);
  if (madre) return [madre];
  const unicas = (l) => l.filter((x, i) => x && l.findIndex((y) => y?.clave === x.clave) === i);
  if (texto.includes(',')) { const l = unicas(texto.split(/,|\s+y\s+/i).map(marca)); if (l.length) return l; }
  // Sin comas, todas las partes tienen que ser marcas: "Día y Noche" no es Día.
  const partes = texto.split(/\s+(?:y|e)\s+|\s*[/+]\s*/i).map(marca);
  if (partes.length > 1 && partes.every(Boolean)) return unicas(partes);
  return [{ clave: t.replace(/ com(?: ar)?$/, '').replace(/ /g, ''), nombre: null }];
}

/** Clave para la dirección de la página: "Mc Donald´s" → "mcdonalds"; '' si no es un comercio. */
export const claveComercio = (comercio) => comerciosDe(comercio)[0]?.clave ?? '';
