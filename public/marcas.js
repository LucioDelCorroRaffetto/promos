// Dibujos de la app: íconos propios (trazos SVG) y "tapas" de cada comercio.
// No usa logos de terceros: las marcas conocidas se escriben con sus colores y el resto lleva
// el ícono de su rubro. Así no se pide nada a otros sitios (ver la CSP en index.html).

const TRAZOS = {
  // Rubros
  supermercados: '<path d="M2.5 3.5h2.6l2.7 11.2a1.6 1.6 0 0 0 1.6 1.2h7.9a1.6 1.6 0 0 0 1.6-1.2l1.6-7.2H6"/><circle cx="9.8" cy="19.8" r="1.4"/><circle cx="17" cy="19.8" r="1.4"/>',
  gastronomia: '<path d="M4 10.5a8 6.5 0 0 1 16 0z"/><path d="M3 14h18M4.5 17.5h15a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3zM9 7.6h.01M12.5 6.6h.01M15.5 8h.01"/>',
  combustible: '<path d="M4 20.5V5.5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M2.5 20.5h13M6.8 7h4.4v3.5H6.8zM14 12h1.5a1.8 1.8 0 0 1 1.8 1.8v2.4a1.7 1.7 0 0 0 3.4 0V9.2L17.5 6"/>',
  farmacia: '<rect x="3" y="3" width="18" height="18" rx="4.5"/><path d="M12 7.8v8.4M7.8 12h8.4"/>',
  indumentaria: '<path d="M8.5 3.5 3 6.6l1.8 4.2 2.4-.9v10.6h9.6V9.9l2.4.9L21 6.6l-5.5-3.1a3.5 3.5 0 0 1-7 0z"/>',
  hogar: '<path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3"/><path d="M3 12.8a2 2 0 0 1 4 0V15h10v-2.2a2 2 0 0 1 4 0V18H3zM5.5 18v2M18.5 18v2"/>',
  viajes: '<path d="M21 3.2c-1-1-2.6-.9-3.6.1L13.800 7 5 4.700 3.500 6.200l7 4.100-3.600 3.700-2.700-.4L3 14.800l3.700 2.500L9.200 21l1.200-1.200-.4-2.700 3.700-3.600 4.100 7 1.500-1.500L17 10.200l3.700-3.500c1-1 1.200-2.600.3-3.500z"/>',
  transporte: '<rect x="4" y="3.500" width="16" height="14" rx="3"/><path d="M4 11.500h16M12 3.500v8M6.500 17.500V20M17.500 17.500V20M7.800 14.500h.01M16.200 14.500h.01"/>',
  servicios: '<path d="M5.500 3v18l2.200-1.500L9.800 21l2.200-1.500 2.200 1.500 2.100-1.500 2.200 1.500V3l-2.200 1.500L14.200 3 12 4.500 9.800 3 7.700 4.500zM9 9.500h6M9 13.500h6"/>',
  entretenimiento: '<path d="M3 8.500V6.500a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a3.500 3.500 0 0 0 0 7v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a3.500 3.500 0 0 0 0-7zM14.500 4.500v2.500M14.500 10.700v2.600M14.500 17v2.500"/>',
  educacion: '<path d="M12 6.500C10 4.800 7 4.200 3 4.500v13.800c4-.3 7 .3 9 2 2-1.700 5-2.300 9-2V4.500c-4-.3-7 .3-9 2zM12 6.500v13.800"/>',
  mascotas: '<path d="M12 11.500c-2.600 0-5.500 3-5.500 5.800 0 1.700 1.200 2.700 2.700 2.700 1 0 1.700-.5 2.800-.5s1.800.5 2.800.5c1.500 0 2.700-1 2.700-2.700 0-2.800-2.900-5.800-5.500-5.800z"/><circle cx="5" cy="11" r="1.700"/><circle cx="9" cy="6" r="1.800"/><circle cx="15" cy="6" r="1.800"/><circle cx="19" cy="11" r="1.700"/>',
  belleza: '<path d="M8 11h8v8.500a1.500 1.500 0 0 1-1.500 1.500h-5A1.500 1.500 0 0 1 8 19.500zM9.500 11V6.500L14.500 3v8M8 15h8"/>',
  shopping: '<path d="M5 8h14l1 11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500"/>',
  otros: '<path d="M12.200 3.500H19a1.500 1.500 0 0 1 1.500 1.500v6.800a2 2 0 0 1-.6 1.400l-7.200 7.200a2 2 0 0 1-2.800 0l-6.300-6.300a2 2 0 0 1 0-2.800l7.200-7.200a2 2 0 0 1 1.400-.6zM16.300 7.700h.01"/>',
  // Interfaz
  electro: '<rect x="3" y="4.500" width="18" height="12" rx="2.500"/><path d="M8.500 20h7M12 16.500V20M12.800 7.500 10.500 10.700h3l-2.300 3.200"/>',
  todo: '<rect x="3.500" y="3.500" width="7" height="7" rx="2"/><rect x="13.500" y="3.500" width="7" height="7" rx="2"/><rect x="3.500" y="13.500" width="7" height="7" rx="2"/><rect x="13.500" y="13.500" width="7" height="7" rx="2"/>',
  inicio: '<path d="M3.500 11 12 3.800 20.500 11M5.500 9.500v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9M10 20.500v-6h4v6"/>',
  fuego: '<path d="M12 21.500a6.700 6.700 0 0 0 6.700-6.800c0-4.200-3-5.700-4.200-8.500-.4-1-.6-2-.5-3.200-3.300 1.300-5 4.300-4.600 7.500C8.200 10 7.700 9 7.700 7.800c-1.600 1.700-2.400 4-2.400 6.500a6.800 6.800 0 0 0 6.700 7.200zM12 21.500c-1.700 0-3-1.300-3-3.100 0-1.900 1.500-2.700 3-4.700 1.500 2 3 2.800 3 4.700 0 1.800-1.300 3.100-3 3.100z"/>',
  perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 20.500c.6-4 3.900-6 8-6s7.400 2 8 6"/>',
  buscar: '<circle cx="10.800" cy="10.800" r="6.800"/><path d="m16 16 4.800 4.800"/>',
  chispa: '<path d="M12 2.800c.9 5.300 3.900 8.300 9.200 9.200-5.300.9-8.300 3.900-9.200 9.200-.9-5.300-3.900-8.300-9.200-9.200 5.300-.9 8.300-3.900 9.200-9.200z"/>',
  enviar: '<path d="M12 19.500V5M5.500 11.500 12 5l6.500 6.500"/>',
  lugar: '<path d="M12 21.500c4.500-4.600 7-8.200 7-11.500a7 7 0 0 0-14 0c0 3.300 2.500 6.900 7 11.500z"/><circle cx="12" cy="10" r="2.600"/>',
  cerrar: '<path d="M5.500 5.500l13 13M18.500 5.500l-13 13"/>',
  calendario: '<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  billete: '<rect x="2.500" y="6" width="19" height="12" rx="2.500"/><circle cx="12" cy="12" r="2.700"/><path d="M6 12h.01M18 12h.01"/>',
  reloj: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.300l3.500 2"/>',
  tarjeta: '<rect x="2.500" y="5" width="19" height="14" rx="3"/><path d="M2.500 10h19M6.500 15h4"/>',
  cupon: '<path d="M3 8.500V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1.500a3.500 3.500 0 0 0 0 7V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1.500a3.500 3.500 0 0 0 0-7zM9.500 14.500l5-5M9.700 9.700h.01M14.300 14.300h.01"/>',
  moneda: '<circle cx="12" cy="12" r="8.500"/><path d="M10 9.500 12.300 8v8.500"/>',
  lapiz: '<path d="M4 20l1-4.500L16.500 4a2 2 0 0 1 2.900 0l.6.600a2 2 0 0 1 0 2.900L8.500 19 4 20zM14.500 6l3.500 3.500"/>',
  tilde: '<path d="m4.500 12.500 5 5 10-11"/>',
  corazon: '<path d="M12 20.300 4.300 12.600a4.900 4.900 0 0 1 0-6.900 4.900 4.900 0 0 1 6.900 0l.8.800.8-.8a4.900 4.900 0 0 1 6.900 0 4.900 4.900 0 0 1 0 6.900z"/>',
  compartir: '<circle cx="18" cy="5.500" r="2.500"/><circle cx="6" cy="12" r="2.500"/><circle cx="18" cy="18.500" r="2.500"/><path d="m8.300 10.800 7.400-4.100M8.300 13.200l7.400 4.100"/>',
  afuera: '<path d="M14 4h6v6M20 4l-9 9M18 13.500v4.500a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4.500"/>',
  derecha: '<path d="m9 5 7 7-7 7"/>',
  aviso: '<path d="M12 4 2.500 20h19zM12 10v4.500M12 17.300h.01"/>',
  candado: '<rect x="4.500" y="10.500" width="15" height="10" rx="2.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>',
  banco: '<path d="M3 9.500 12 4l9 5.500zM4 20h16M6 9.500V17M10 9.500V17M14 9.500V17M18 9.500V17"/>',
};
export const icono = (id, clase = '') => `<svg class="ico ${clase}" viewBox="0 0 24 24" aria-hidden="true">${TRAZOS[id] ?? TRAZOS.otros}</svg>`;

/** Color de cada rubro para las tapas sin marca conocida. */
const COLOR_RUBRO = {
  supermercados: '#15803d', gastronomia: '#c2410c', combustible: '#b45309', farmacia: '#0f766e', indumentaria: '#6d28d9', hogar: '#1d4ed8',
  viajes: '#0369a1', transporte: '#334155', servicios: '#475569', entretenimiento: '#be123c', educacion: '#a16207', electro: '#1d4ed8', cupon: '#c2410c', mascotas: '#92400e',
  belleza: '#be185d', shopping: '#a21caf', otros: '#3f6212',
};

// [nombres compactos (exactos; con * al final, prefijo), texto, fondo, letra, clase de letra]
const MARCAS = [
  ['coto,cotodigital,supermercadoscoto', 'COTO', '#e2001a', '#fff', 'negra'], ['dia,supermercadosdia,diaonline,tiendasdia', 'Día', '#d50f25', '#fff', 'negra'],
  ['changomas*,masonline,hiperchangomas', 'ChangoMás', '#0b9a3c', '#fff', 'negra'], ['jumbo*', 'Jumbo', '#0a8f3c', '#ffe600', 'negra'], ['disco,supermercadosdisco', 'Disco', '#d9001b', '#fff', 'negra'],
  ['vea,supermercadosvea', 'Vea', '#ffd400', '#d9001b', 'negra'], ['carrefour*', 'Carrefour', '#1e4fa0', '#fff', 'negra'], ['laanonima*', 'La Anónima', '#1b3f8b', '#fff', 'negra'],
  ['cooperativaobrera*', 'Cooperativa Obrera', '#00733e', '#fff', 'negra'], ['makro*', 'makro', '#c8102e', '#ffdd00', 'negra'], ['mayoristanini,nini', 'nini', '#fff', '#003da5', 'negra'], ['masgo', 'MásGo', '#0b9a3c', '#fff', 'negra'],
  ['ypf*,fullypf,tiendafullypf', 'YPF', '#0451a5', '#fff', 'negra'], ['shell*', 'Shell', '#ffd500', '#dd1d21', 'negra'], ['axion*', 'AXION', '#4b1a8a', '#fff', 'negra'], ['pumaenergy*', 'Puma Energy', '#00843d', '#fff', 'negra'],
  ['mcdonalds*,mcdonald', "McDonald's", '#c8102e', '#ffc72c', 'negra'], ['burgerking*', 'Burger King', '#f5ebdc', '#d62300', 'negra'], ['mostaza*', 'Mostaza', '#ffc400', '#c1121f', 'negra'], ['starbucks*', 'Starbucks', '#00653e', '#fff', 'fina'],
  ['havanna*', 'Havanna', '#f7c600', '#7a1f1f', 'serif'], ['rapanui*', 'Rapanui', '#5b2a1a', '#f3dfc1', 'serif'], ['luccianos*', "Lucciano's", '#111', '#e9d8a6', 'serif'], ['freddo*', 'Freddo', '#1b1b1b', '#fff', 'fina'], ['grido*', 'Grido', '#004b9b', '#fff', 'negra'],
  ['pedidosya*', 'PedidosYa', '#fa0050', '#fff', 'negra'], ['rappi*', 'Rappi', '#ff441f', '#fff', 'negra'],
  ['farmacity*', 'Farmacity', '#00a19a', '#fff', 'negra'], ['farmaplus*', 'Farmaplus', '#e4002b', '#fff', 'negra'], ['farmalife*', 'Farmalife', '#00843d', '#fff', 'negra'], ['farmaonline*', 'Farmaonline', '#0077c8', '#fff', 'negra'], ['openfarma*', 'Openfarma', '#0a5ca8', '#fff', 'negra'], ['juleriaque*', 'Juleriaque', '#111', '#fff', 'fina'],
  ['fravega*', 'Frávega', '#4b1fa3', '#fff', 'negra'], ['musimundo*', 'Musimundo', '#e30613', '#fff', 'negra'], ['cetrogar*', 'Cetrogar', '#23318c', '#ff8a00', 'negra'], ['naldo*', 'Naldo', '#fff', '#d1121c', 'negra'], ['oncity*', 'OnCity', '#ff5a00', '#fff', 'negra'],
  ['samsung*', 'SAMSUNG', '#0c1f8a', '#fff', 'ancha'], ['easy,easyargentina', 'easy', '#e4002b', '#fff', 'negra'], ['sodimac*', 'Sodimac', '#0055a5', '#fff', 'negra'], ['arredo*', 'arredo', '#efe7da', '#2b2b2b', 'fina'], ['compragamer*', 'Compra Gamer', '#111827', '#ff6a00', 'negra'], ['bidcom*', 'Bidcom', '#0b1f3a', '#fff', 'negra'],
  ['topper*', 'topper', '#111', '#fff', 'negra'], ['underarmour*', 'UNDER ARMOUR', '#111', '#fff', 'ancha'], ['nike*', 'NIKE', '#111', '#fff', 'cursiva'], ['adidas*', 'adidas', '#111', '#fff', 'negra'], ['puma', 'PUMA', '#111', '#fff', 'negra'], ['mizuno*', 'MIZUNO', '#0a2a6b', '#fff', 'ancha'], ['decathlon*', 'DECATHLON', '#3643ba', '#fff', 'cursiva'],
  ['dexter*', 'DEXTER', '#e10600', '#fff', 'cursiva'], ['stockcenter*', 'Stock Center', '#ff6a00', '#111', 'negra'], ['moov*', 'MOOV', '#111', '#ddff00', 'negra'], ['sportline*', 'Sportline', '#0a2a6b', '#fff', 'cursiva'], ['opensports*', 'Open Sports', '#0057b8', '#fff', 'cursiva'], ['solodeportes*', 'Solo Deportes', '#d6001c', '#fff', 'cursiva'],
  ['grimoldi*', 'Grimoldi', '#1c1c1c', '#fff', 'serif'], ['macowens*', 'Macowens', '#16253d', '#fff', 'serif'], ['montagne*', 'Montagne', '#1f3d2b', '#fff', 'ancha'], ['merrell*', 'MERRELL', '#1a1a1a', '#f58220', 'ancha'], ['tous', 'TOUS', '#f3ece4', '#222', 'ancha'], ['devre*', 'DEVRÉ', '#efeae4', '#222', 'ancha'], ['paruolo*', 'PARUOLO', '#222', '#fff', 'ancha'], ['47street*', '47 Street', '#ff5fa2', '#fff', 'negra'],
  ['cabify*', 'Cabify', '#6b3df5', '#fff', 'negra'], ['uber,ubereats', 'Uber', '#111', '#fff', 'fina'], ['telepase*', 'TelePASE', '#0067b1', '#ffd400', 'negra'], ['sube', 'SUBE', '#009ee3', '#fff', 'negra'],
  ['aerolineasargentinas*', 'Aerolíneas Argentinas', '#0a4b8c', '#fff', 'fina'], ['almundo*', 'almundo', '#ff5a00', '#fff', 'negra'], ['despegar*', 'despegar', '#4300d2', '#fff', 'negra'], ['plataforma10*', 'Plataforma 10', '#0a3d91', '#ffd100', 'negra'], ['flybondi*', 'flybondi', '#fdbe15', '#222', 'negra'], ['jetsmart*', 'JetSMART', '#002e6d', '#fff', 'negra'],
  ['cinemark*', 'Cinemark', '#b5121b', '#fff', 'negra'], ['hoyts*', 'Hoyts', '#111', '#e50914', 'negra'], ['cinepolis*', 'Cinépolis', '#0a2a6b', '#ffd100', 'negra'], ['showcase*', 'Showcase', '#0b1f3a', '#fff', 'ancha'],
  ['puppis*', 'Puppis', '#00a9a5', '#fff', 'negra'], ['naturallife*', 'Natural Life', '#2f7d32', '#fff', 'negra'], ['mercadolibre*', 'Mercado Libre', '#ffe600', '#2d3277', 'negra'], ['amazon*', 'amazon', '#131a22', '#ff9900', 'negra'], ['aliexpress*', 'AliExpress', '#e62e04', '#fff', 'negra'], ['tiendamia*', 'Tiendamia', '#ff5a00', '#fff', 'negra'],
];
const EXACTAS = new Map(); const PREFIJOS = [];
for (const [nombres, texto, fondo, letra, clase] of MARCAS) for (const n of nombres.split(',')) {
  const m = { texto, fondo, letra, clase };
  if (n.endsWith('*')) PREFIJOS.push([n.slice(0, -1), m]); else EXACTAS.set(n, m);
}
const compacto = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Marca cuyo nombre es exactamente ese (ya compacto), sin mirar prefijos: "nikelshoes" no es Nike. */
export const marcaExacta = (c) => EXACTAS.get(c) ?? PREFIJOS.find(([p]) => c === p)?.[1] ?? null;

/** Marca conocida para un comercio, o null. */
export function marcaDe(comercio) {
  const c = compacto(comercio);
  return EXACTAS.get(c) ?? PREFIJOS.find(([p]) => c.startsWith(p))?.[1] ?? null;
}

const REGLAS_OFERTA = [
  ['viajes', /vuelo|pasaje|hotel|ida y vuelta|a[eé]rea|brasil|miami|madrid|europa/i], ['gastronomia', /hamburgues|pizza|helado|caf[eé] en|2x1 en comida/i],
  ['electro', /notebook|celular|smart|tv\b|auricular|monitor|heladera|lavarropas|aire acond|parlante|tablet|teclado|mouse|cargador|freidora|galaxy|iphone|\d+ ?gb|cafetera|ventilador/i], ['hogar', /silla|mesa|colch|s[aá]bana|sill[oó]n|olla|sart[eé]n/i],
  ['indumentaria', /zapatilla|remera|campera|buzo|pantal|ojota|short|medias|mochila|topper|nike|adidas/i], ['belleza', /perfume|shampoo|crema|maquilla|desodorante/i],
  ['supermercados', /yerba|aceite|leche|gaseosa|cerveza|vino|jab[oó]n|detergente|pa[ñn]al|arroz|fideos|galletit|\bkg\b|\b\d+ ?(gr?s?|ml|l|lts?)\b|arvejas|at[uú]n|az[uú]car|harina|coto\b/i], ['educacion', /libro|juguete|lego|curso/i], ['mascotas', /perro|gato|mascota/i],
];
/** Rubro aproximado de una oferta de Telegram, solo para elegir el dibujo. */
export const rubroDeOferta = (o) => (o.tema === 'viajes' ? 'viajes' : REGLAS_OFERTA.find(([, re]) => re.test(o.titulo))?.[0] ?? (o.conCupon ? 'cupon' : 'otros'));

/** Mueve un poco el tono según el nombre: dos comercios del mismo rubro no quedan iguales. */
function variarTono(hex, nombre) {
  let h = 0; for (const c of compacto(nombre)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b); const d = max - Math.min(r, g, b); const l = max - d / 2;
  if (!d) return hex;
  const tono = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `hsl(${Math.round(tono * 60 + ((h % 7) - 3) * 9 + 360) % 360} ${Math.round((d / (1 - Math.abs(2 * l - 1))) * 100)}% ${Math.round(l * 100 - (h % 3) * 3)}%)`;
}

/** Cómo se dibuja la tapa: { texto, fondo, letra, clase, icono }. */
export function tapaDe(comercio, rubro) {
  const m = marcaDe(comercio);
  if (m) return { ...m, icono: null };
  return { texto: String(comercio ?? '').replace(/^https?:\/\/|^www\.|\.com(\.ar)?\/?$/gi, ''), fondo: variarTono(COLOR_RUBRO[rubro] ?? COLOR_RUBRO.otros, comercio), letra: '#fff', clase: '', icono: rubro };
}
