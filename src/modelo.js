// Modelo de datos de una promo y catálogos fijos.
import { createHash } from 'node:crypto';
import { normalizar } from './texto.js';

/**
 * @typedef {Object} Promo
 * @property {string}   id               "<fuente>:<idEnLaFuente>", estable entre actualizaciones
 * @property {string}   entidad          id de banco/billetera (ver ENTIDADES)
 * @property {string}   comercio         "McDonald's", "Coto", "Edenor"...
 * @property {string}   rubro            id de RUBROS
 * @property {string}   titulo           texto corto tal como lo publica el banco
 * @property {number|null} descuentoPct  20 = 20 % de descuento/reintegro
 * @property {number|null} cuotas        cuotas sin interés (máximo)
 * @property {{monto:number, frecuencia:string|null}|null} tope
 * @property {number[]} dias             1 = lunes ... 7 = domingo; [] = todos los días
 * @property {string|null} desde         'YYYY-MM-DD'
 * @property {string|null} hasta         'YYYY-MM-DD'
 * @property {string[]} medios           'credito', 'debito', 'qr-modo', 'visa', 'mastercard'...
 * @property {string}   condiciones      resumen corto de requisitos
 * @property {string}   url              dónde verla en la página oficial
 * @property {string}   fuente           'bbva', 'galicia'...
 * @property {string}   verificadaEl     fecha ISO de la última vez que la vimos en la fuente
 * @property {string}   creadaEl
 * @property {string}   huella           hash de los campos importantes (para detectar cambios)
 */

/** Bancos, billeteras y otros. Si tiene lector en src/fuentes/index.js, se actualiza sola. */
// segmentos: los que sus promos piden por nombre (ver requisitos.js); en "Mi perfil" se puede marcar cuál tenés.
export const ENTIDADES = [
  { id: 'galicia', nombre: 'Galicia', tipo: 'banco', segmentos: ['Eminent'] },
  { id: 'bbva', nombre: 'BBVA', tipo: 'banco' },
  { id: 'santander', nombre: 'Santander', tipo: 'banco', segmentos: ['Black', 'Platinum', 'Sorpresa'] },
  { id: 'nacion', nombre: 'Banco Nación', tipo: 'banco' },
  { id: 'provincia', nombre: 'Banco Provincia', tipo: 'banco' },
  { id: 'macro', nombre: 'Macro', tipo: 'banco', segmentos: ['Selecta', 'Platinum'] },
  { id: 'icbc', nombre: 'ICBC', tipo: 'banco' },
  { id: 'supervielle', nombre: 'Supervielle', tipo: 'banco', segmentos: ['Identité'] },
  { id: 'ciudad', nombre: 'Banco Ciudad', tipo: 'banco' },
  { id: 'credicoop', nombre: 'Credicoop', tipo: 'banco' },
  { id: 'patagonia', nombre: 'Banco Patagonia', tipo: 'banco', segmentos: ['Singular'] },
  { id: 'hipotecario', nombre: 'Banco Hipotecario', tipo: 'banco' },
  { id: 'comafi', nombre: 'Comafi', tipo: 'banco', segmentos: ['Único', 'Platinum'] },
  { id: 'santafe', nombre: 'Banco Santa Fe', tipo: 'banco' },
  { id: 'entrerios', nombre: 'Banco Entre Ríos', tipo: 'banco' },
  { id: 'sanjuan', nombre: 'Banco San Juan', tipo: 'banco' },
  { id: 'santacruz', nombre: 'Banco Santa Cruz', tipo: 'banco' },
  { id: 'bancor', nombre: 'Bancor', tipo: 'banco' },
  { id: 'corrientes', nombre: 'Banco de Corrientes', tipo: 'banco' },
  { id: 'columbia', nombre: 'Banco Columbia', tipo: 'banco' },
  { id: 'bpn', nombre: 'BPN (Neuquén)', tipo: 'banco' },
  { id: 'chubut', nombre: 'Banco del Chubut', tipo: 'banco' },
  { id: 'bse', nombre: 'Banco Santiago del Estero', tipo: 'banco' },
  { id: 'bica', nombre: 'Banco Bica', tipo: 'banco' },
  { id: 'piano', nombre: 'Banco Piano', tipo: 'banco' },
  { id: 'dino', nombre: 'Banco Dino', tipo: 'banco' },
  { id: 'brubank', nombre: 'Brubank', tipo: 'banco', segmentos: ['Plan Plus', 'Plan Ultra'] },
  { id: 'mercadopago', nombre: 'Mercado Pago', tipo: 'billetera' },
  { id: 'modo', nombre: 'MODO', tipo: 'billetera' },
  { id: 'uala', nombre: 'Ualá', tipo: 'billetera' },
  { id: 'naranjax', nombre: 'Naranja X', tipo: 'billetera' },
  { id: 'personalpay', nombre: 'Personal Pay', tipo: 'billetera' },
  { id: 'prex', nombre: 'Prex', tipo: 'billetera' },
  { id: 'yoy', nombre: 'YOY (ICBC)', tipo: 'billetera' },
  { id: 'buepp', nombre: 'Buepp (Ciudad)', tipo: 'billetera' },
  { id: 'montemar', nombre: 'Montemar', tipo: 'financiera' },
  { id: 'binance', nombre: 'Binance', tipo: 'exchange' },
  { id: 'bancodelsol', nombre: 'Banco del Sol', tipo: 'banco' },
  { id: 'visa', nombre: 'Visa', tipo: 'tarjeta' },
  { id: 'mastercard', nombre: 'Mastercard', tipo: 'tarjeta' },
  { id: 'amex', nombre: 'American Express', tipo: 'tarjeta' },
  { id: 'cabal', nombre: 'Cabal', tipo: 'tarjeta' },
  { id: 'sidecreer', nombre: 'Sidecreer', tipo: 'tarjeta' },
  { id: 'carrefour', nombre: 'Carrefour Banco / Mi Carrefour', tipo: 'comercio' },
  { id: 'coto', nombre: 'Comunidad Coto / tarjeta TCI', tipo: 'comercio' },
  { id: 'clublanacion', nombre: 'Club La Nación', tipo: 'club' },
  { id: 'clarin365', nombre: 'Clarín 365', tipo: 'club' },
  { id: 'clublavoz', nombre: 'Club La Voz (Córdoba)', tipo: 'club' },
  { id: 'clublagaceta', nombre: 'Club La Gaceta (Tucumán)', tipo: 'club' },
  { id: 'clubeldia', nombre: 'Club El Día (La Plata)', tipo: 'club' },
  { id: 'anses', nombre: 'ANSES (jubilados, AUH)', tipo: 'programa' },
  { id: 'tarjetaba', nombre: 'Ciudadanía Porteña / Tarjeta BA', tipo: 'programa' },
  { id: 'todos', nombre: 'Todos los medios de pago', tipo: 'todos' },
];

export const RUBROS = [
  { id: 'supermercados', nombre: 'Supermercados', claves: ['supermercado', 'super ', 'hipermercado', 'carrefour', 'coto', 'dia ', 'jumbo', 'disco', 'vea', 'changomas', 'mas go', 'makro', 'la anonima', 'vital', 'diarco', 'maxiconsumo'] },
  { id: 'gastronomia', nombre: 'Gastronomía', claves: ['coffee', 'tea ', 'bodegon', 'panaderia', 'confiteria', 'cantina', 'grill', 'pastas', 'wine', 'eat', 'bistro', 'parrilla', 'gastronom', 'restaurant', 'resto', 'bar ', 'cafe', 'cafeteria', 'helad', 'pizz', 'burger', 'mcdonald', 'mostaza', 'starbucks', 'havanna', 'grido', 'freddo', 'pedidosya', 'rappi', 'parrilla', 'sushi', 'vinoteca', 'vineria', 'bodega'] },
  { id: 'combustible', nombre: 'Combustible', claves: ['combustible', 'ypf', 'petrobras', 'gulf', 'shell', 'axion', 'puma', 'nafta', 'estacion de servicio'] },
  { id: 'farmacia', nombre: 'Farmacia y salud', claves: ['farma', 'farmac', 'salud', 'optica', 'perfumer', 'farmacity', 'dermo'] },
  { id: 'indumentaria', nombre: 'Indumentaria y calzado', claves: ['lenceria', 'adidas', 'vans', 'crocs', 'north face', 'merrell', 'hush puppies', 'stock center', 'sarkany', 'bowen', 'dexter', 'lazaro', 'macowens', 'equus', 'devre', 'yagmour', 'rever pass', 'indumentaria', 'ropa', 'calzado', 'zapatill', 'moda', 'deporte', 'sport', 'zara', 'grimoldi', 'lacoste', 'cheeky', 'grisino', 'montagne'] },
  { id: 'hogar', nombre: 'Hogar y electro', claves: ['pintureri', 'bazar', 'repuestos', 'electricidad', 'samsung', 'hogar', 'electro', 'muebl', 'ferreter', 'deco', 'colchon', 'fravega', 'musimundo', 'garbarino', 'easy', 'sodimac', 'blanco'] },
  { id: 'viajes', nombre: 'Viajes y turismo', claves: ['viaje', 'turismo', 'hotel', 'aerolin', 'vuelo', 'despegar', 'almundo', 'alojamiento'] },
  { id: 'transporte', nombre: 'Transporte y movilidad', claves: ['bike', 'transporte', 'movilidad', 'cabify', 'uber', 'didi', 'sube', 'peaje', 'estacionamiento', 'tren', 'colectivo', 'vehicul', 'autos', 'neumatic'] },
  { id: 'servicios', nombre: 'Servicios y cuentas', claves: ['servicio', 'factura', 'luz', 'gas ', 'agua', 'internet', 'telefon', 'celular', 'edenor', 'edesur', 'metrogas', 'personal', 'claro', 'movistar', 'telecentro', 'alquiler', 'expensas', 'seguro', 'streaming', 'netflix', 'spotify'] },
  { id: 'entretenimiento', nombre: 'Entretenimiento', claves: ['padel', 'club', 'entretenim', 'cine', 'teatro', 'recital', 'show', 'espectacul', 'museo', 'parque', 'arena', 'ticket', 'hoyts', 'cinemark'] },
  { id: 'educacion', nombre: 'Educación y librerías', claves: ['juguete', 'toys', 'educa', 'librer', 'libro', 'jugueter', 'didactic', 'curso', 'escolar'] },
  { id: 'mascotas', nombre: 'Mascotas', claves: ['mascota', 'veterinar', 'puppis', 'pet ', 'pets'] },
  { id: 'belleza', nombre: 'Belleza y cuidado', claves: ['belleza', 'peluquer', 'barberia', 'estetica', 'cosmet', 'spa'] },
  { id: 'shopping', nombre: 'Shopping y regalos', claves: ['shopping', 'regalo', 'regaleria'] },
  { id: 'otros', nombre: 'Otros', claves: [] },
];

/** Adivina el rubro a partir de textos (nombre del comercio, categoría que da el banco, etc.). */
// Los textos van en orden de confianza: primero la categoría que da el banco, después el nombre.
export function inferirRubro(...textos) {
  for (const texto of textos) {
    const t = ` ${normalizar(texto)} `;
    for (const r of RUBROS) {
      // Al principio de una palabra: "transporte" no contiene "sport", "coderhouse" no es "house".
      if (r.claves.some((c) => t.includes(` ${c.trimStart()}`))) return r.id;
    }
  }
  return 'otros';
}

const CAMPOS_HUELLA = ['comercio', 'rubro', 'titulo', 'descuentoPct', 'cuotas', 'tope', 'dias', 'desde', 'hasta', 'medios', 'condiciones'];

export function huella(p) {
  const base = JSON.stringify(CAMPOS_HUELLA.map((k) => p[k] ?? null));
  return createHash('sha1').update(base).digest('hex').slice(0, 12);
}

/** Qué campos cambiaron entre dos versiones de la misma promo. */
export function camposCambiados(vieja, nueva) {
  return CAMPOS_HUELLA.filter((k) => JSON.stringify(vieja[k] ?? null) !== JSON.stringify(nueva[k] ?? null));
}
