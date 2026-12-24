// Destino de una oferta de viaje, leído del título, para ilustrarla con una foto del lugar.
import { CREDITOS } from './destinos-creditos.js';

// [id de la foto, nombre, cómo aparece escrito]. Sin acentos y en minúscula.
const LUGARES = [
  ['copacabana', 'Copacabana', 'copacabana|ipanema'],
  ['buzios', 'Búzios', 'buzios'], ['cabofrio', 'Cabo Frío', 'cabo frio'], ['arraial', 'Arraial do Cabo', 'arraial(?! d.?ajuda)'],
  ['rio', 'Río de Janeiro', 'rio de janeiro|barra d[ae] tijuca|cristo redentor|pan de azucar|(?<!banco |santander )rio(?! (?:gallegos|cuarto|grande|negro|hondo|turbio|tercero|ceballos|de la plata|colorado|mayo|pinturas|nilo|sena|amazonas|mendoza|danubio|rin|bermejito)\\b)'],
  ['florianopolis', 'Florianópolis', 'florianopolis|floripa|canasvieiras'], ['maragogi', 'Maragogi', 'maragogi'], ['maceio', 'Maceió', 'maceio'],
  ['portogalinhas', 'Porto de Galinhas', 'porto (?:de )?galinhas'], ['recife', 'Recife', 'recife'], ['pipa', 'Pipa', 'praia d[ae] pipa|playa d[ae] pipa'],
  ['natal', 'Natal', '(?<!feliz |ciudad |tierra |pueblo |casa )natal(?! (?:del|de (?!brasil))\\b)'], ['jericoacoara', 'Jericoacoara', 'jericoacoara|jeri'], ['fortaleza', 'Fortaleza', 'fortaleza'],
  ['portoseguro', 'Porto Seguro', 'porto seguro|trancoso|arraial d.?ajuda'], ['salvador', 'Salvador de Bahía', '(?<!el |san )salvador(?! de jujuy)(?: de bahia)?|morro de san pablo|morro de sao paulo'],
  ['saopaulo', 'San Pablo', '(?<!morro de )(?:san pablo|sao paulo)'], ['iguazu', 'Cataratas del Iguazú', 'iguazu|foz do iguacu|cataratas'],
  ['cancun', 'Cancún', 'cancun'], ['playadelcarmen', 'Playa del Carmen', 'playa del carmen|riviera maya|cozumel'], ['tulum', 'Tulum', 'tulum'], ['holbox', 'Holbox', 'holbox'],
  ['puntacana', 'Punta Cana', 'punta[ -]cana'], ['bayahibe', 'Bayahibe', 'bayahibe|la romana'], ['aruba', 'Aruba', 'aruba'], ['curazao', 'Curazao', 'curazao|curacao'],
  ['panama', 'Panamá', 'panama(?! city)'], ['jamaica', 'Jamaica', 'jamaica|montego bay|negril'], ['cuba', 'Cuba', 'cuba|la habana|varadero'],
  ['sanandres', 'San Andrés', 'san andres(?! de giles)'], ['cartagena', 'Cartagena', 'cartagena(?!,? \\(?(?:espana|murcia))'], ['bogota', 'Bogotá', 'bogota'],
  ['miami', 'Miami', 'miami'], ['orlando', 'Orlando', 'orlando|(?<!crucero )disney(?! ?(?:\\+|plus|paris))'], ['nuevayork', 'Nueva York', 'nueva york|new york|nyc|manhattan'],
  ['losangeles', 'Los Ángeles', 'los angeles'], ['lasvegas', 'Las Vegas', 'las vegas'],
  ['madrid', 'Madrid', 'madrid'], ['barcelona', 'Barcelona', 'barcelona(?!,? \\(?venezuela)'], ['roma', 'Roma', '(?<!tomates? |colonia )roma'], ['milan', 'Milán', 'milan'], ['venecia', 'Venecia', 'venecia(?! las vegas)'],
  ['paris', 'París', 'paris(?! las vegas)|disney(?:land)? paris'], ['londres', 'Londres', 'londres'], ['amsterdam', 'Ámsterdam', 'amsterdam'], ['lisboa', 'Lisboa', 'lisboa'], ['berlin', 'Berlín', 'berlin'],
  ['estambul', 'Estambul', 'estambul|capadocia'], ['grecia', 'Grecia', 'santorini|atenas|mykonos'], ['dubai', 'Dubái', 'dubai'], ['tokio', 'Tokio', 'tokio'],
  ['tailandia', 'Tailandia', 'tailandia|bangkok|phuket'], ['polinesia', 'Polinesia', 'bora bora|polinesia|tahiti'], ['marruecos', 'Marruecos', 'marruecos|marrakech'], ['egipto', 'Egipto', 'egipto|el cairo'],
  ['santiago', 'Santiago de Chile', '(?<!camino de )santiago(?! (?:del estero|de compostela|de cuba|de los|maratea))'], ['lima', 'Lima', '(?<!verde |color |mochila |valija )lima'], ['cusco', 'Machu Picchu', 'cusco|cuzco|machu picchu'],
  ['montevideo', 'Montevideo', 'montevideo'], ['puntadeleste', 'Punta del Este', 'punta del este'],
  ['bariloche', 'Bariloche', 'bariloche'], ['mendoza', 'Mendoza', 'mendoza'], ['salta', 'Salta', 'salta(?! (?:(?:la|las|el|los|tu) |en paracaidas|de alegria))|jujuy|purmamarca'], ['ushuaia', 'Ushuaia', 'ushuaia'],
  ['calafate', 'El Calafate', 'calafate|perito moreno'], ['cordoba', 'Córdoba', 'cordoba(?!,? \\(?(?:espana|mexico|colombia)| y granada)|carlos paz'], ['mardelplata', 'Mar del Plata', 'mar del plata'], ['buenosaires', 'Buenos Aires', 'buenos aires'],
];
// Si no nombra ninguna ciudad: un lugar conocido de ese país o región.
const REGIONES = [
  ['rio', 'Brasil', 'brasil'], ['puntacana', 'el Caribe', 'caribe|republica dominicana'], ['cancun', 'México', 'mexico'], ['santiago', 'Chile', 'chile'], ['lisboa', 'Portugal', 'portugal'],
  ['madrid', 'España', 'espana'], ['roma', 'Italia', 'italia'], ['paris', 'Europa', 'europa|eurotrip|francia'], ['londres', 'Inglaterra', 'inglaterra|reino unido'], ['cusco', 'Sudamérica', 'peru|sudamerica'],
  ['cartagena', 'Colombia', 'colombia'], ['montevideo', 'Uruguay', 'uruguay'], ['nuevayork', 'Estados Unidos', 'estados unidos|(?<!visa (?:de |para )?)usa(?! (?:tu|tus|el|la|los|las|este|esta|un|cupon|codigo)\\b)|ee\\.? ?uu'], ['tokio', 'Japón', 'japon'], ['estambul', 'Turquía', 'turquia'], ['grecia', 'Grecia', 'grecia'],
];
const patron = (l) => l.map(([id, nombre, re]) => ({ id, nombre, re: new RegExp(`(?<![a-z0-9])(?:${re})(?![a-z0-9])`) }));
const lugares = patron(LUGARES); const regiones = patron(REGIONES);
const CIUDADES = 'buenos aires|bs\\.? ?as\\.?|aeroparque|ezeiza|cordoba|rosario|mendoza|salta|tucuman|bariloche|neuquen|iguazu|mar del plata|ushuaia|el calafate|santiago|montevideo|san pablo|sao paulo|lima|panama|bogota|madrid|miami|rio de janeiro';

const ARG = 'buenos aires|bs\\.? ?as\\.?|aeroparque|ezeiza|cordoba|cba|rosario|mendoza|salta|tucuman|bariloche|neuquen|resistencia|bahia blanca';
const OTRAS = 'neuquen|tucuman|rosario|asuncion|ibiza|resistencia|posadas|trelew|puerto madryn|san juan|la rioja|catamarca';
const TODOS = [...LUGARES, ...REGIONES].map((l) => l[2]).join('|') + '|argentina|chile|' + CIUDADES + '|' + ARG;
const SEP = '(?:, | y | o |/| e )';
const NO_DESTINO = [
  // excepciones: hasta fin de frase
  /\b(?:excepto|salvo|(?<!% )menos(?! (?:de|en) )|no incluye|no valid[oa]s? (?:para|en))\b[^.;:!?)|]*/g,
  // desde / salida / escala + cualquier lugar
  new RegExp('\\b(?:(?:desde|(?:saliendo|salen) (?:de|desde)|salidas?(?: de| desde| en)?|sale de|partiendo de(?:sde)?|via|origen|(?:con )?(?:escalas?|conexion(?:es)?|stopover) en|para los de)|atencion|desde el interior|escalas? \\()[^a-z0-9$]{1,6}(?:la ciudad de )?(?:' + TODOS + ')(?![a-z0-9])(?:' + SEP + '(?:' + ARG + ')(?![a-z0-9])|(?: y | o | e )(?:' + TODOS + ')(?![a-z0-9]))*', 'g'),
  // "¡Cordoba! Vuelos a ..."
  new RegExp('^[^a-z0-9]*(?:' + ARG + ')(?=[!:][^a-z0-9]*(?:hay )?(?:vuelos|paquetes) a )', 'g'),
  // ORIGEN - DESTINO, ORIGEN a DESTINO (origen argentino, sin "a"/"en" adelante)
  new RegExp('(?<![a-z0-9])(?<!(?:^|[^a-z])(?:a|en|por|hacia) )(?:' + ARG + '|santiago de chile|montevideo)(?:(?: a (?!partir|pasos|solo|precio|tan|un|la |los |las |mitad|[0-9$]|u\\$|us|ar\\$))|[^a-z0-9,.+!?;:]+(?=(?:' + TODOS + '|' + OTRAS + ')(?![a-z0-9])))', 'g'),
];

/** { id, nombre, archivo, autor, licencia, pagina } del primer destino que nombra el título, o null. */
export function destinoDe(titulo) {
  let t = String(titulo ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/#(\w+)/g, (_, h) => h.replace(/([a-z])([A-Z])/g, '$1 $2')).toLowerCase().replace(/\s+/g, ' ');
  for (const re of NO_DESTINO) t = t.replace(re, ' ');
  for (const lista of [lugares, regiones]) {
    let mejor = null;
    for (const l of lista) { const i = CREDITOS[l.id] ? t.search(l.re) : -1; if (i >= 0 && (!mejor || i < mejor.i)) mejor = { ...l, i }; }
    if (mejor) { const [autor, licencia, pagina] = CREDITOS[mejor.id]; return { id: mejor.id, nombre: mejor.nombre, archivo: `destinos/${mejor.id}.jpg`, autor, licencia, pagina }; }
  }
  return null;
}
