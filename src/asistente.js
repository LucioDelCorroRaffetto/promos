// Asistente de promos: entiende preguntas en castellano ("quiero comer un mac", "¿y mañana?", "¿qué
// locales de Palermo?") y contesta con las promos que ya están en la app. Corre en el dispositivo:
// ni la pregunta, ni los bancos, ni la ubicación salen de ahí.
import { estado, loTengo, presentar, claveVisible, soloBancos } from './consulta.js';
import { comoLoTengo, textoPide } from './tarjetas.js';
import { ENTIDADES, RUBROS } from './modelo.js';
import { OFICIAL, km, textoKm } from './zonas.js';
import { compacto, diaSemana, distancia, normalizar, ultimoDia, DIAS_LARGOS } from './texto.js';

const LARGO_MAX = 600;
const SUGERENCIAS = ['Quiero comer un Mac', 'Súper para mañana', 'Cargar nafta', '¿Qué hay de bueno hoy?'];
const POR_TANDA = 4;

// ---------- Vocabulario ----------
// re: cómo lo dice la gente · com: qué comercios son · rubro: dónde buscar si ninguno coincide
const ANTOJOS = [
  { re: /\b(?:macs?|mc|big mac|ma?c ?donal\w*|cajita feliz|mcflurry|mccombo)\b/, no: /maquillaj|labial|cosmetic|apple|compu|macbook|notebook/, nombre: "McDonald's", com: /^mc ?donald/, rubro: 'gastronomia' },
  { re: /\bburger ?king\b|\bbk\b/, nombre: 'Burger King', com: /^burger ?king/, rubro: 'gastronomia' },
  { re: /\brappi\b/, nombre: 'Rappi', com: /^rappi/, rubro: 'gastronomia' },
  { re: /\bpedidos ?ya\b/, nombre: 'PedidosYa', com: /^pedidos ?ya/, rubro: 'gastronomia' },
  { re: /\bhambur\w+|\bburgers?\b/, nombre: 'hamburguesas', com: /burger|hamburg|^mc ?donald|^mostaza|wendys/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bpizz\w*/, nombre: 'pizza', com: /\bpizz(?:a|e)/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bkios(?:k|c)os?\b|\bmaxikiosc\w*/, nombre: 'kioscos', com: /\bkiosc|maxikiosc/, rubro: 'gastronomia' },
  { re: /\bhelad(?:os?|itos?|erias?)\b/, nombre: 'helado', com: /helad|^grido|^freddo|^rapanui|^lucciano|^chungo|^cadore/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bcafe(?:s|citos?|terias?)?\b|\bmerendar\b|\bmerienda\b|\bdesayun\w*|\bmedialunas?\b/, nombre: 'café', com: /\bcafe|coffee|starbucks|^havanna|^cabrales|bonafide|^tostado/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bsushi\b|\bramen\b/, nombre: 'sushi', com: /sushi|\bramen\b|^osaka\b/, rubro: 'gastronomia' },
  { re: /\bempanadas?\b/, nombre: 'empanadas', com: /empanad/, rubro: 'gastronomia' },
  { re: /\bverdulerias\b|\bfruterias?\b/, nombre: 'verdulerías', com: /verduler|fruter|\bfrutas\b/, solo: 'supermercados', rubro: 'supermercados' },
  { re: /\bcarnicerias?\b/, nombre: 'carnicerías', com: /carnic/, solo: 'supermercados', rubro: 'supermercados' },
  { re: /\basados?\b|\bparrillas?\b|\bcarne\b/, nombre: 'parrilla y carne', com: /parrilla|carnic|frigorific|asador/, rubro: 'gastronomia' },
  { re: /\bdelivery\b|\bpedir comida\b|\bpedidos ?ya\b|\brappi\b/, nombre: 'delivery', com: /pedidos ?ya|rappi/, rubro: 'gastronomia' },
  { re: /\b(?:cervezas?|cervecerias?|birras?|bar|bares|pub|tragos)\b/, nombre: 'cerveza y bares', com: /cervec|birra|\bpub\b|^antares|beer|\bbar\b/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\b(?:tortas?|postres?|algo dulce|facturas|panaderias?|pastelerias?)\b(?! de (?:luz|gas|agua|internet))/, nombre: 'panadería y cosas dulces', com: /pasteler|\btortas?\b|panader|postre/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bvinos?\b|\bvinotecas?\b/, nombre: 'vinos', com: /\bvin[oa]|wine|bodega|vinoteca/, rubro: 'gastronomia' },
  { re: /\b(?:comer|comida|comidas|cenar|cena|almorzar|almuerzo|restaurante?s?|resto|restos|hambre|gastronomia|algo rico|cita|aniversario|antojo)\b/, no: /\b(?:perr|gat|mascota|cachorr)/, nombre: 'salir a comer', rubro: 'gastronomia' },
  { re: /\b(?:super|supermercados?|mandados?|mayoristas?|alimentos|changuito|bebidas?|gaseosas?|fernet|champagne?|champan|sidras?|pan(?:es)? dulces?|turron(?:es)?|garrapinadas?|brindis|brindar|lacteos|leche|fiambres?|verduras?)\b|\bcompras? del mes\b/, nombre: 'el súper', rubro: 'supermercados' },
  { re: /\b(?:naftas?|combustible|gasoil|gnc|cargar el auto|llenar el tanque|estacion de servicio)\b/, nombre: 'nafta', rubro: 'combustible' },
  { re: /\bperfumes?\b|\bperfumerias?\b|\bmaquillaje\b|\blabial(?:es)?\b|\bcosmetic\w*/, nombre: 'perfumería y maquillaje', com: /perfum|parfum|^rouge|pigmento|juleriaque|get the look|cosmet|makeup|beauty/, rubro: 'belleza' },
  { re: /\b(?:farmacias?|remedios?|medicamentos?|panal(?:es)?|ibuprofeno|salud|protector(?:es)? solar(?:es)?|repelentes?)\b|\bpara la (?:presion|diabetes)\b|\binsulina\b/, nombre: 'farmacia', rubro: 'farmacia' },
  { re: /\banteojos\b|\blentes\b|\bopticas?\b/, nombre: 'ópticas', com: /optic|vision/, rubro: 'farmacia' },
  { re: /\bzapatillas?\b|\bzapas\b|\bbotines\b/, nombre: 'zapatillas', com: /dexter|stock center|open sports|^moov|^nike|^adidas|^topper|^vans\b|^puma\b|^reebok|grid\b|sport|solo deportes|^fila\b/, solo: 'indumentaria', rubro: 'indumentaria' },
  { re: /\bzapatos?\b|\bzapaterias?\b|\bcalzados?\b|\bbotas\b|\bsandalias\b/, nombre: 'calzado', com: /calzad|zapat|shoes|^grimoldi|hush puppies|^viamo|^paruolo|^sarkany|^batistella/, rubro: 'indumentaria' },
  { re: /\bbebes?\b|\bropa de (?:nen[eo]s?|nenas?|chicos)\b/, no: /panal|leche/, nombre: 'ropa de bebés y chicos', com: /\bbaby\b|\bbebes?\b|^mimo\b|^cheeky|^grisino|\bkids\b/, rubro: 'indumentaria' },
  { re: /\b(?:trajes?(?: de bano)?|bikinis?|polleras?|medias|zapatos|ropa|remeras?|camisas?|pantalon(?:es)?|jeans?|vestidos?|camperas?|buzos?|indumentaria|vestirme|mallas?)\b/, nombre: 'ropa', rubro: 'indumentaria' },
  { re: /\b(?:tele|teles|televisor(?:es)?|celular(?:es)?|celu|heladeras?|lavarropas|aires? acondicionados?|electrodomesticos?|electro|notebooks?|compu|computadoras?|macbooks?|ventilador(?:es)?|tecnologia|smart ?tv)\b/, nombre: 'electro y tecnología', com: /fravega|cetrogar|^naldo|musimundo|megatone|^on ?city|^samsung|^motorola|^sony|^bidcom|casa del audio|^castillo|^gadnic|newsan|^hisense|compra ?gamer|electro|^maxiconsumo electro/, rubro: 'hogar' },
  { re: /\bcolchon(?:es)?\b|\bsommiers?\b/, nombre: 'colchones', com: /colchon|sommier|simmons|cardeuse|springwall|cannon/, rubro: 'hogar' },
  { re: /\bpinturas?\b|\bpinturerias?\b/, nombre: 'pinturerías', com: /pintur|colorshop|^prestigio|^rex\b/, rubro: 'hogar' },
  { re: /\b(?:arbol(?:ito)?|adornos?|luces|guirnaldas?|decoracion) (?:de |para )?(?:la )?navidad\b|\b(?:muebles?|deco|decoracion|bazar|hogar|ferreterias?|sabanas)\b/, nombre: 'la casa', rubro: 'hogar' },
  { re: /\b(?:taxis?|uber|cabify|didi|remis)\b/, nombre: 'taxis y autos por app', com: /cabify|\buber|didi|taxi|remis/, rubro: 'transporte' },
  { re: /\b(?:colectivos?|bondis?|subtes?|(?:la|tarjeta|cargar|con) sube|(?<=^)sube(?=$)|trenes|tren|transporte)\b/, nombre: 'el transporte', com: /transporte|\bsube\b|colectiv|subte|\btren/, rubro: 'transporte' },
  { re: /\b(?:cubiertas?|neumaticos?|gomeria|lubricentro|cambio de aceite|bateria del auto|repuestos)\b/, nombre: 'neumáticos y taller', com: /neumat|gomeria|pirelli|goodyear|michelin|bridgestone|lubricentro/, rubro: 'transporte' },
  { re: /\bbicis?\b|\bbicicletas?\b|\bbicicleterias?\b/, nombre: 'bicicletas', com: /bicicl|\bbikes?\b/, rubro: 'transporte' },
  { re: /\bfloreria\b|\bramo de flores\b/, nombre: 'florerías', com: /floreria/, rubro: 'shopping' },
  { re: /\bchocolates?\b|\bbombones\b/, nombre: 'chocolates', com: /chocolat|bombon/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bpeajes?\b/, nombre: 'peajes', com: /peaje|telepase|autopista/, rubro: 'transporte' },
  { re: /\bhotel(?:es)?\b|\balojamientos?\b|\bhospedaje\b|\bcabanas?\b/, nombre: 'hoteles', com: /\bhotel|hosteria|\bposada\b|booking|\bcabanas\b|\bapart\b/, solo: 'viajes', rubro: 'viajes' },
  { re: /\b(?:viajes?|viajar|vuelos?|vacaciones|pasajes?|volar|turismo|aereos?|playa)\b/, nombre: 'viajes', com: /viaje|turismo|despegar|almundo|aerolin|hotel|assist|plataforma ?10|travel|flybondi|jetsmart|avantrip|^trip|chevallier|andesmar/, solo: 'viajes', rubro: 'viajes' },
  { re: /\bcines?\b|\bpeliculas?\b/, nombre: 'el cine', com: /\bcine|hoyts|cinemark|cinepolis|showcase|multiplex/, rubro: 'entretenimiento' },
  { re: /\bteatros?\b|\brecital(?:es)?\b|\bentradas?\b/, nombre: 'teatro y recitales', com: /teatro|ticket|plateanet|\bentradas?\b|movistar arena/, solo: 'entretenimiento', rubro: 'entretenimiento' },
  { re: /\bgimnasios?\b|\bgym\b|\bentrenar\b/, nombre: 'gimnasios', com: /megatlon|\bgym|gimnas|sportclub|sport club|fitness|\bfiter\b|\bon ?fit\b/, rubro: 'entretenimiento' },
  { re: /\b(?:salir|salidas?|entretenimiento|paseos?|pasear)\b/, nombre: 'salidas', rubro: 'entretenimiento' },
  { re: /\bjuguet\w*|\bnenes?\b|\bnenas?\b/, nombre: 'juguetes', com: /juguet|\btoy|kinderland|didactic|^cebra|mono coco|city kids|creciendo|tateti/, rubro: 'educacion' },
  { re: /\blibros?\b|\blibrerias?\b|\butiles\b/, nombre: 'libros y librería', com: /librer|libro|cuspide|yenny|ateneo/, rubro: 'educacion' },
  { re: /\b(?:mascotas?|perros?|gatos?|veterinarias?|alimento balanceado)\b/, nombre: 'mascotas', rubro: 'mascotas' },
  { re: /\b(?:peluquerias?|peluquero|barberias?|spa|depilacion|belleza|unas)\b/, nombre: 'belleza', rubro: 'belleza' },
  { re: /\bregal(?:os?|ar|arle)\b|\bdia de(?: la| el|l)? (?:madre|padre|nino|amigo)\b|\bcumple(?:anos)?\b|\bpapa noel\b|\bamigo invisible\b/, nombre: 'regalos', rubro: 'shopping', chips: ['Juguetes', 'Perfume', 'Ropa'] },
  { re: /\bshoppings?\b/, nombre: 'shoppings', com: /shopping|\bmall\b|\bpaseo\b|galerias/, rubro: 'shopping' },
  { re: /\bfacturas? de (?:luz|gas|agua|internet)\b|\bpagar (?:la luz|el gas|servicios)\b|\binternet\b|\bservicios\b|\bstreaming\b/, nombre: 'servicios', com: /edenor|edesur|metrogas|naturgy|\baysa\b|servicio|factura|telecentro|movistar|^claro\b|^personal\b|flow\b/, rubro: 'servicios' },
  // Al final: solo si no nombró otra cosa.
  { re: /\bnavidad\b|\b(?:las|estas) fiestas\b/, nombre: 'la compra navideña en el súper', rubro: 'supermercados', chips: ['Regalos', 'Juguetes'] },
  { re: /\bpara (?:mi|mis|un|una|el|la) (?:viej[oa]s?|mama|papa|madre|padre|novi[oa]|espos[oa]|marido|mujer|herman[oa]s?|hij[oa]s?|sobrin[oa]s?|abuel[oa]s?|suegr[oa]|amig[oa]s?|ti[oa]s?|cunad[oa]|ahijad[oa])\b/, nombre: 'regalos', rubro: 'shopping', chips: ['Juguetes', 'Perfume', 'Ropa'] },
];

// Los primeros son una marca sola (se muestran todas sus promos); el resto, muchos comercios.
const MARCAS_SOLAS = 4;
const esMarca = (tema) => tema?.tipo === 'comercio' || (tema?.tipo === 'antojo' && tema.i < MARCAS_SOLAS);

// Palabras comunes que también son el nombre de algún local: solas en medio de una frase no lo nombran.
const COMUNES = new Set('tiempo seria cambia siempre esquina estacion plaza sale new urquiza onda centro todo punto mundo vida casa grande nuevo nueva idea bueno sol luna norte sur este oeste'.split(' '));

// Bancos con nombres que son también lugares, palabras o supermercados: piden "banco", "con" o "tarjeta" adelante.
const AMBIGUOS = new Set(['provincia', 'ciudad', 'santafe', 'entrerios', 'sanjuan', 'santacruz', 'corrientes', 'columbia', 'chubut', 'bica', 'piano', 'dino', 'carrefour', 'coto', 'patagonia', 'bancodelsol', 'montemar', 'hipotecario']);
const ALIAS = {
  mercadopago: ['mercado pago', 'mercadopago', 'mp', 'meli'], galicia: ['galicia'], bbva: ['bbva', 'frances'], santander: ['santander', 'rio'], nacion: ['nacion', 'bna'], provincia: ['provincia'], macro: ['macro'],
  ciudad: ['ciudad'], naranjax: ['naranja x', 'naranjax', 'naranja', 'nx'], uala: ['uala'], modo: ['modo'], personalpay: ['personal pay', 'personalpay'], amex: ['american express', 'amex'], mastercard: ['mastercard', 'master card', 'master'], visa: ['visa'],
  anses: ['anses', 'jubilado', 'jubilada', 'jubilados', 'auh'], tarjetaba: ['tarjeta ba', 'ciudadania portena'], yoy: ['yoy'], buepp: ['buepp'], bpn: ['bpn'], bse: ['bse'], clublanacion: ['club la nacion', 'club ln', 'club nacion'], clarin365: ['clarin 365', '365 clarin', 'tarjeta 365', 'club 365', 'club clarin', '365 plus', 'clarin'], clublavoz: ['club la voz', 'la voz del interior'], clublagaceta: ['club la gaceta', 'la gaceta'], clubeldia: ['club el dia', 'diario el dia'], bancodelsol: ['sol'], bancor: ['bancor'], corrientes: ['corrientes'], chubut: ['chubut'], bica: ['bica'], piano: ['piano'], dino: ['dino'], columbia: ['columbia'], carrefour: ['carrefour'], coto: ['coto'], icbc: ['icbc'], binance: ['binance'],
};
const SIEMPRE = { provincia: ['cuenta dni', 'bapro', 'provincia net'] };
const SIN_BANCO = 'todos';
// Medios que no necesitan tarjeta de crédito.
const SIN_CREDITO = /^(?:debito|maestro|dinero-en-cuenta|cuenta-dni|buepp|prepaga|qr-mercadopago)$/;
const CLUBES = new Set(ENTIDADES.filter((e) => e.tipo === 'club').map((e) => e.id)); // se usan con la credencial, no con una tarjeta de crédito
const conCredito = (p) => Boolean(p.medios?.includes('credito')) && !p.medios.some((m) => SIN_CREDITO.test(m)); // si el banco no lo dice, no se descarta
const minuscula = (s) => s[0].toLowerCase() + s.slice(1);
const entre = (s) => (s ? ` (${s})` : '');
const soloDe = (p) => soloBancos(p).replace(/^solo (?!algunos)/, 'solo clientes de ');
const quienDe = (p) => nombreDe(p.entidad) + entre(soloDe(p));
// Marcas de productos: los bancos publican por comercio, no por marca.
const PRODUCTOS = /\b(?:philco|atma|lenovo|hp|dell|asus|acer|olympikus|liliana|whirlpool|drean|bgh|tcl|noblex|motorola|gafa|patrick|peabody|oster|electrolux|samsung|lg)\b/g;
const DUDA = /\btopes?\b|\bvenc\w+|\bvence\b|\bhasta cuando\b|\bcuanto dura\b|\bcondiciones\b/;
const nombreDe = (id) => (id === SIN_BANCO ? 'cualquier medio de pago' : null) ?? ENTIDADES.find((e) => e.id === id)?.nombre ?? id;
const FRASES_BANCO = ENTIDADES.filter((e) => e.id !== SIN_BANCO).flatMap((e) => {
  const nombres = ALIAS[e.id] ?? [normalizar(e.nombre).replace(/^banco (?:de |del )?/, '')];
  return [...nombres.map((n) => ({ id: e.id, n, ambiguo: AMBIGUOS.has(e.id) })), ...(SIEMPRE[e.id] ?? []).map((n) => ({ id: e.id, n, ambiguo: false }))];
}).sort((a, b) => b.n.length - a.n.length)
  .map((f) => ({ ...f, re: new RegExp(`(?:^| )((?:(?:con|sin|tengo|y|o|e) )?(?:(?:el|la|mi|una?) )?${f.ambiguo ? '(?:banco (?:de |del )?|tarjeta (?:de )?)' : '(?:banco (?:de |del )?|tarjeta (?:de )?)?'}${f.n})(?= |$)`), reCon: f.ambiguo ? new RegExp(`(?:^| )((?:con|tengo) (?:el |la |mi )?${f.n})(?= |$)`) : null }));

const VACIAS = new Set(`buscalo buscala buscalos buscalas a al algo alguna algunas alguno algunos ahi ahora aca alla aqui asi aun aunque bien bueno buena buenas buenos busco buscame buscar cada che como comprar comprame con conviene cosa cosas cual cuales cuando cuanto cuanta cuantas cuantos dame de decime del desde descuento descuentos dia dias donde dos e el ella ellas ellos en encontrar es esa ese eso esta estan estar estas este esto estoy favor gastar gracias gustaria hasta hay hola hoy ir la las le les lo locales local los mas me mejor mejores mi mis mostrame mucho muy necesito ni no nos o oferta ofertas otra otras otro otros pagar pagando para pero poder podes podrias por porque precio promo promos promocion promociones puedo que queria quiero quisiera recomendas recomendame reintegro saber se ser si sin sobre solo son soy su sucursal sucursales tambien te tenes tengo tiene tienen todo todas todos tomar tu un una unas uno unos usar usarla usa uso va vale valen ver vez voy y ya yo zona cerca adheridos adheridas adherido barrio pesos plata lucas mil banco bancos tarjeta tarjetas billetera billeteras credito debito efectivo cuotas cuota interes tope manana pasado finde semana lunes martes miercoles jueves viernes sabado domingo link pagina oficial direccion direcciones ultimo ultima primera primero segunda segundo tercera tercero cuarta cuarto pide piden condiciones requisitos condicion requisito aplica sirve sirven funciona ayuda ayudame queda quedan algun ningun tanto anda andan dale ok listo genial noche tarde mediodia mio mia mios casa mama papa madre padre novia novio hijo hija hijos amigo amiga amigos barato barata baratos baratas nuevo nueva lugar lugares opcion opciones ayer siguiente siguientes quien aprovechar disponible disponibles vigente vigentes adherida estes comprarme llevar pasar pagarlo hacer hago tenemos hubiera habra ahorro ahorrar ahorras gasto viene proxima proximo entonces cliente clientes cobro cobrar feriado menos min minimo segun alguien mostrar pasame tirame tira pinta rica rico ricos conviene conviena compro debo cualquiera ninguno ninguna eminent gratis nene pago pagas pagan compro onda tipo che posta igual bueno dije digo quise decir digamos entonces barrios estoy vivo ando voy llego consigo encuentro existe existen despues cuenta vida pueden vista leer pantalla paciencia disculpe disculpa perdon molestias molestia online caja mentira misma mismo ah ey era pregunte preguntaba proba probemos nvm olvidate acuerdo acordaba entiendo entiende explico explica explicame anos conseguir consiga siempre nunca verdad mire mira oiga queria hacen hace me dijo dijeron dicen dijiste creo idea alla tampoco igual capaz calculo medio rato ratito chica chico senora senor grande chiquito calle iglesia equivoque equivocado cambio cambie cambiamos juntar combinar sumar compararme comparame compara comparar dan da den vencen vence duran dura funcionan pasada pasado anterior ese aquel aquella cosas porcentaje porcentajes maximo maxima minima total devuelven descuentan ahi esos esas dias acuerdas decis decias decirme contame conta contas fijate averigua consulta consultar pregunta duda dudas tardes dias senal rapido urgente ultimamente encima ademas aparte incluso solamente solito justo recien todavia tenia tenian habia haber hubo estaba estaban quede quedo quedaria llamaba llama dice llamado bro tiempo seria serian cambia cambian manejo telefono persona aplicacion app bajar bajarla descargar instalar horario horarios estacionamiento papel papeles documento esquina estacion plaza sale salen new centro posible quizas`.split(/\s+/));

// Cómo se escribe en el celular.
const JERGA = [[/\b(?:q|k|ke)\b(?! ?\d)/g, 'que'], [/\b(?:xq|pq|porq)\b/g, 'porque'], [/\b(?:tngo|tng)\b/g, 'tengo'], [/\btmb\b/g, 'tambien'], [/\bdnd\b/g, 'donde'], [/\bpa\b/g, 'para'], [/\b(?:morfar|morfi|lastrar|papear)\b/g, 'comer'], [/\b(?:nah|naah|nop)\b/g, 'no'], [/\bfds\b/g, 'finde'], [/\b(?:dsp|dps)\b/g, 'despues'], [/\b(?:bco)\b/g, 'banco'], [/\b(?:tc)\b/g, 'tarjeta de credito'], [/\b(?:td)\b/g, 'tarjeta de debito']];
// Escribir sin la tecla ñ ("anio", "ninios") y emojis que nombran lo que se busca.
const SIN_ENIE = [[/\bverduler(?:ia|o)\b/g, 'verdulerias'], [/\bcarniceros?\b/g, 'carnicerias'], [/\b(?:ja){2,}j?\b|\bja+j[aj]*\b|\b(?:je){2,}\b|\bxd+\b/g, ' '], [/\b(?:por|x) las dudas\b/g, ' '], [/\bsmash(?:es)?(?: burgers?)?\b/g, 'hamburguesas'], [/\b(?:h?amburg|jamburg)\w*\b/g, 'hamburguesas'], [/\b(\d{1,2}) pagos\b/g, '$1 cuotas'], [/\bnavid(?!ad\b)[a-z]+\b/g, 'navidad'], [/\b(a|ni|ba|due|pequ?e|ma|compa|sue|cari|espa|monta|caba|pa|cumplea|u)ni(o|a|os|as|al|ales|ana|ero|era)\b/g, '$1n$2']];
const EMOJIS = [[/🍕/gu, 'pizza'], [/🍔|🍟/gu, 'hamburguesa'], [/🍣/gu, 'sushi'], [/🍦|🍨|🍧/gu, 'helado'], [/☕/gu, 'cafe'], [/🍺|🍻/gu, 'cerveza'], [/🍷/gu, 'vino'], [/🥩/gu, 'asado'], [/🍽/gu, 'comer'], [/🛒/gu, 'supermercado'], [/⛽/gu, 'nafta'], [/💊/gu, 'farmacia'], [/👟/gu, 'zapatillas'], [/👕|👗|👖/gu, 'ropa'], [/🎁/gu, 'regalos'], [/🎄|🎅/gu, 'navidad'], [/🧸/gu, 'juguetes'], [/✈/gu, 'viaje'], [/🎬|🍿/gu, 'cine'], [/📱/gu, 'celular'], [/🐶|🐱|🐾/gu, 'mascotas'], [/💄/gu, 'maquillaje'], [/📚/gu, 'libros']];
const conPalabras = (t) => EMOJIS.reduce((x, [re, por]) => x.replace(re, ` ${por} `), t);
// Faltas de ortografía: se comparan por cómo suenan ("sapatillas", "eladera", "kiero").
const suena = (w) => w.replace(/ch/g, '1').replace(/h/g, '').replace(/qu(?=[ei])|[kq]/g, 'k').replace(/c(?=[ei])|z/g, 's').replace(/c/g, 'k').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/g(?=[ei])/g, 'j').replace(/x/g, 's').replace(/(.)\1+/g, '$1');
const BIEN_ESCRITAS = 'quiero comprar necesito busco hacer hay hoy hola algo cerca barrio descuento descuentos promocion hamburguesa hamburguesas pizza pizzas helado helados cafe sushi empanadas asado carne carniceria cerveza cervezas bebidas vino restaurante restaurant comer cenar supermercado farmacia remedios medicamentos panales perfume maquillaje zapatillas zapatos calzado ropa vestido camisa campera remera celular celulares heladera lavarropas televisor ventilador acondicionado notebook computadora colchon muebles juguete juguetes libros libreria hotel vacaciones viaje viajes pasajes regalo regalos navidad cumpleanos gimnasio peluqueria veterinaria mascotas nafta cine teatro bicicleta anteojos chocolate manana viernes jueves miercoles sabado domingo tarjeta banco'.split(' ');
const POR_SONIDO = new Map(BIEN_ESCRITAS.map((w) => [suena(w), w]));
const BANCOS_LARGOS = [['mercadopago', 'mercado pago'], ['personalpay', 'personal pay'], ['santander', 'santander'], ['galicia', 'galicia'], ['supervielle', 'supervielle'], ['hipotecario', 'hipotecario'], ['credicoop', 'credicoop']];
const sinJerga = (t) => [...JERGA, ...SIN_ENIE].reduce((x, [re, por]) => x.replace(re, por), t);

// ---------- Leer la pregunta ----------
const sumarDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const fechaCorta = (iso) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
const pesos = (n) => `$${Math.round(n).toLocaleString('es-AR')}`;

const PORCENTAJE_DICHO = /\b(?:hacen|hace|dan|da|descuentan|descuenta|devuelven|aplican|era|del?) el (\d{2})\b(?! de [a-z]*(?:ro|zo|il|yo|io|to|re)\b)/;
/** "hoy", "mañana", "el finde", "el viernes", "el 28", "28/12" -> fecha; '' si no nombra ningún día; 'mal' si no existe o ya pasó. */
export function leerFecha(crudo, hoy) {
  const t = normalizar(crudo).replace(PORCENTAJE_DICHO, ' ');
  const m = /(?:^|\s)(\d{1,2})\s*[/-]\s*(\d{1,2})(?!\d)/.exec(crudo) ?? /\b(?:el|dia) (\d{1,2})(?: de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))?(?= |$)/.exec(t);
  if (m) {
    const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const mes = m[2] ? (Number(m[2]) || meses.indexOf(m[2]) + 1) : 0;
    let [a, mm] = hoy.split('-').map(Number);
    if (mes) mm = mes;
    for (let i = 0; i < 13; i++) {
      const f = `${a}-${String(mm).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      if (f >= hoy && new Date(`${f}T12:00:00Z`).getUTCDate() === Number(m[1])) return f;
      if (mes) a++; else if (++mm > 12) { mm = 1; a++; }
    }
    return 'mal';
  }
  if (/\b(?:ayer|anteayer|semana pasada|mes pasado)\b/.test(t)) return 'mal';
  const fija = /\bnochebuena\b/.test(t) ? '12-24' : /\ben navidad\b|\bdia de navidad\b/.test(t) ? '12-25' : /\b(?:fin de ano|noche vieja)\b/.test(t) ? '12-31' : /\bano nuevo\b/.test(t) ? '01-01' : /\b(?:dia de reyes|para reyes)\b/.test(t) ? '01-06' : '';
  if (fija) { const a = Number(hoy.slice(0, 4)); const f = `${`${a}-${fija}` >= hoy ? a : a + 1}-${fija}`; return f <= sumarDias(hoy, 90) ? f : ''; }
  if (/\b(?:semana (?:que viene|proxima|siguiente)|(?:proxima|otra) semana)\b/.test(t)) return sumarDias(hoy, 8 - diaSemana(hoy));
  if (/\bpasado manana\b/.test(t)) return sumarDias(hoy, 2);
  if (/(?<!\b(?:la|esta) )\bmanana\b/.test(t) && !/\blos (?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\b/.test(t)) return sumarDias(hoy, 1);
  if (/\b(?:hoy|ahora|esta noche|esta tarde)\b/.test(t)) return hoy;
  if (/\b(?:finde|fin de semana)\b/.test(t)) return diaSemana(hoy) >= 6 ? hoy : sumarDias(hoy, 6 - diaSemana(hoy));
  const i = DIAS_LARGOS.findIndex((d) => new RegExp(`\\b${normalizar(d)}s?\\b`).test(t));
  return i >= 0 ? sumarDias(hoy, (i + 1 - diaSemana(hoy) + 7) % 7) : '';
}

/** "gastar 50 lucas", "$50.000", "80 mil" -> pesos; null si no habla de plata. */
export const leerMonto = (crudo) => leerMontos(crudo)[0]?.v ?? null;

/** Todos los montos del texto, con el lugar donde están. */
export function leerMontos(crudo) {
  const t = String(crudo).toLowerCase(); const lista = [];
  const m = /(\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(mil(?:lon(?:es)?)?|lucas?|k|palos?|pesos)?(?![\d%/])/g;
  for (const x of t.matchAll(m)) {
    const n = Number(x[2].replace(/\./g, '').replace(',', '.'));
    const u = x[3] ?? '';
    const v = n * (/^mil$|^luca|^k$/.test(u) ? 1000 : /^palo|^millon/.test(u) ? 1e6 : 1);
    if ((x[1] || u || v >= 1000) && v >= 100 && v <= 1e8) lista.push({ v, i: x.index, f: x.index + x[0].length, miles: /^mil$|^luca|^k$/.test(u) });
  }
  return lista;
}

/**
 * "30 mil en el súper y 8 mil en la farmacia" -> un pedazo de texto por compra, con su monto.
 * Si no hay un monto por pedazo, [] (por ejemplo "entre 30 y 50 mil en el súper").
 */
export function partirCompras(crudo) {
  const t = String(crudo).toLowerCase();
  const montos = leerMontos(t);
  if (!montos.length || montos.length > 4 || /\bentre \$?\s*\d/.test(t)) return [];
  const miles = montos.some((m) => m.miles);
  const trozo = (x) => {
    const m = leerMontos(x);
    if (m.length) return m.length === 1 ? { texto: x, monto: m[0].v } : null;
    // "30 en el súper y 8 mil en la farmacia": el 30 también son miles.
    const suelto = miles && /(?:^|\s)(\d{1,3})(?= (?:en|para|de|a) (?!cada)\p{L})(?! de (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep\w*|octubre|noviembre|diciembre))/u.exec(x)?.[1];
    return suelto && !/\b(?:el|dia) \d/.test(x) ? { texto: x, monto: Number(suelto) * 1000 } : null;
  };
  const porComas = t.split(/[,;.](?!\d)|\s(?:y|e|mas|más)\s/).map(trozo).filter(Boolean);
  if (porComas.length >= 2 && porComas.length >= montos.length) return porComas;
  if (montos.length < 2) return [];
  if (!t.slice(montos.at(-1).f).replace(/[^\p{L}\d]/gu, '')) return montos.map((m, k) => ({ texto: t.slice(montos[k - 1]?.f ?? 0, m.f), monto: m.v })); // "súper 30 mil farmacia 8 mil"
  return montos.map((m, k) => ({ texto: t.slice(m.i, montos[k + 1]?.i), monto: m.v })); // "30 mil súper 8 mil farmacia"
}

/** Números largos como los de una tarjeta o un CBU: no se usan ni se repiten. */
const pareceTarjeta = (s) => /(?:\d[ .-]?){13,}/.test(s);

/** Saca los bancos nombrados: { con, sin, resto }. */
export function leerBancos(t) {
  const con = []; const sin = [];
  let resto = ` ${t} `;
  for (const f of FRASES_BANCO) {
    for (;;) {
      const m = f.re.exec(resto) ?? f.reCon?.exec(resto);
      if (!m) break;
      // "de modo que", "en super macro"... "naranja" y "master" solos alcanzan.
      if (f.id === 'modo' && /^ que /.test(resto.slice(m.index + m[0].length))) break;
      const antes = resto.slice(0, m.index + 1);
      (/^sin /.test(m[1]) || /\b(?:no tengo|no uso|menos|que no sea)\s*(?:el |la |mi |con )?$/.test(antes) || (/^(?:tengo|con) /.test(m[1]) && / no $/.test(antes)) || /^ no(?= (?:ahi|esa|ese|tengo|ya|solo|quiero|mejor|prefiero|uso)\b| $)/.test(resto.slice(m.index + m[0].length)) ? sin : con).push(f.id);
      resto = `${resto.slice(0, m.index)} ${resto.slice(m.index + m[0].length)}`.replace(/ {2,}/g, ' ');
    }
  }
  return { con: [...new Set(con)], sin: [...new Set(sin)], resto: resto.trim() };
}

const nuevoCtx = () => ({ tema: null, fecha: null, con: [], sin: [], zona: '', monto: null, soloCuotas: false, minPct: 0, minCuotas: 0, sinTope: false, debito: false, sinCredito: false, dosPorUno: false, vistos: [], ids: [], foco: null, mios: [], nunca: [], pidioZona: false, memoria: [], menos: null });

/** Prepara el asistente para una lista de promos. zonas: localidades con locales conocidos. */
export function crearAsistente(promos, zonas = []) {
  // Comercios por nombre, con cuántos bancos los tienen (los más conocidos pesan más).
  const comercios = new Map();
  for (const p of promos) {
    const n = normalizar(p.comercio);
    if (!n) continue;
    const k = n.replace(/ /g, '');
    let c = comercios.get(k);
    if (!c) comercios.set(k, c = { n, nombre: p.comercio, promos: [], bancos: new Set() });
    c.promos.push(p); c.bancos.add(p.entidad);
  }
  // "Starbucks Coffee", "Sony Argentina": la gente dice solo la marca.
  const marcas = new Map([...comercios.values()].flatMap((c) => { const m = /^([a-z0-9]{4,}) (?:coffee|argentina)$/.exec(c.n)?.[1]; return m && !comercios.has(m) && !VACIAS.has(m) ? [[m, c]] : []; }));
  const conocidos = [...comercios].filter(([, c]) => c.bancos.size >= 3);
  const fama = (p) => comercios.get(compacto(p.comercio))?.bancos.size ?? 1;
  const setZonas = new Map([...zonas, 'CABA', 'Capital', 'Capital Federal', 'Ciudad de Buenos Aires', 'Microcentro', 'Once', 'Congreso', 'Tribunales', 'Abasto', 'Barrio Norte', 'Las Cañitas', 'Núñez', 'Devoto', 'Urquiza', 'Belgrano R'].map((z) => [normalizar(z), z]));

  const NOMBRES_PROPIOS = /^(?:maria|elisa|rosa|rita|angela|elena|luisa|nueva|real|union|mercedes|carmen|gloria|libertad|sol|flores|parque)$/;
  const aMedias = new Map();
  for (const z of setZonas.keys()) {
    const m = /^(?:villa|general|gral|jose|presidente|ingeniero) ([a-z ]{4,})$/.exec(z)?.[1];
    if (m && !setZonas.has(m) && !NOMBRES_PROPIOS.test(m) && !VACIAS.has(m) && !COMUNES.has(m)) aMedias.set(m, aMedias.has(m) ? '' : z);
  }
  /** Completa el barrio si lo dijo después de "en", "por"…, o si es toda la respuesta. */
  const completarZona = (t, sola) => {
    const entera = sola && aMedias.get(t);
    return entera || t.replace(/\b((?:en|por|cerca de|zona de|zona|barrio|desde) )([a-z]+(?: [a-z]+)?)\b/g, (todo, pre, z) => {
      if (aMedias.get(z)) return pre + aMedias.get(z);
      const [uno, dos] = z.split(' ');
      return aMedias.get(uno) ? `${pre}${aMedias.get(uno)}${dos ? ` ${dos}` : ''}` : todo;
    });
  };

  const temaComercio = (n, nombre) => ({ tipo: 'comercio', n, nombre });
  const temaAntojo = (a) => ({ tipo: 'antojo', i: ANTOJOS.indexOf(a), nombre: a.nombre });
  const antojoDe = (t) => ANTOJOS.find((a) => a.re.test(t) && !a.no?.test(t));

  /** Nombre de comercio dentro del texto: el más largo que coincida entero. */
  function comercioEn(palabras) {
    for (let largo = Math.min(6, palabras.length); largo >= 1; largo--) {
      for (let i = 0; i + largo <= palabras.length; i++) {
        const w = palabras.slice(i, i + largo);
        if (w.every((x) => VACIAS.has(x) || x.length < 2)) continue;
        // "un cafe" o "la pizza" son antojos, aunque exista un local que se llame así.
        const utiles = w.filter((x) => !VACIAS.has(x));
        if (w[0] !== utiles[0] && !['el', 'la', 'los', 'las', 'mi', 'todo'].includes(w[0])) continue;
        const c = comercios.get(w.join(''));
        // En una frase larga, un local poco conocido tiene que ser buena parte de lo que dijo.
        const dichas = palabras.filter((x) => !VACIAS.has(x)).length;
        if (c && palabras.length > utiles.length + 1 && c.bancos.size < 3 && (utiles.some((x) => COMUNES.has(x)) && utiles.length === 1 || utiles.length * 2 < dichas)) continue;
        if (!c && marcas.has(w.join(' '))) { const m = marcas.get(w.join(' ')); return { ...temaComercio(m.n, m.nombre), i, largo, propia: true }; }
        if (!c) continue;
        const antojo = antojoDe(w.join(' '));
        if (antojo && antojoDe(utiles.join(' ')) && utiles.length === 1) continue;
        if (largo === 1 && (w[0].length < 3 || setZonas.has(w[0]))) continue;
        return { ...temaComercio(c.n, c.nombre), i, largo };
      }
    }
    return null;
  }

  /** Corrige palabra por palabra lo que no es un comercio, un barrio ni algo que ya se entienda. */
  const nombresSueltos = new Set([...comercios.values()].flatMap((c) => (c.bancos.size >= 3 ? c.n.split(' ') : [])));
  function corregir(t) {
    return t.split(' ').map((w) => {
      const corta = w.replace(/([a-z])\1{2,}/g, '$1');
      if (corta.length < 4 || VACIAS.has(corta) || comercios.has(corta) || nombresSueltos.has(corta) || setZonas.has(corta) || antojoDe(corta)) return corta;
      const igual = POR_SONIDO.get(suena(corta));
      if (igual) return igual;
      const banco = corta.length >= 6 && BANCOS_LARGOS.find(([k]) => k[0] === corta[0] && Math.abs(k.length - corta.length) <= 2 && distancia(k, corta) <= (k.length >= 10 ? 2 : 1));
      if (banco) return banco[1];
      return corta.length >= 7 ? BIEN_ESCRITAS.find((b) => b.length >= 7 && distancia(b, corta) <= 1) ?? corta : corta;
    }).join(' ');
  }

  /** "mcdonlads", "farmasity": errores de tipeo contra lo más conocido. */
  function parecido(palabras) {
    for (const [lista, extra] of [[conocidos, 0], [comercios, 1]]) for (const largo of [3, 2, 1]) for (let i = 0; i + largo <= palabras.length; i++) {
      const q = palabras.slice(i, i + largo).join('');
      if (q.length < 5 || q.length > 40) continue;
      if (extra && (largo !== palabras.length || q.length < 7)) continue; // los poco conocidos, solo si es todo lo que escribió
      const tol = q.length >= 9 && !extra ? 2 : 1;
      let mejor = null;
      for (const [k, c] of lista) {
        if (Math.abs(k.length - q.length) > tol || k[0] !== q[0]) continue;
        const d = distancia(q, k);
        if (d <= tol && (!mejor || d < mejor.d || (d === mejor.d && c.bancos.size > mejor.c.bancos.size))) mejor = { d, c };
      }
      const a = mejor && antojoDe(mejor.c.n);
      if (a && a.com?.test(mejor.c.n) && ANTOJOS.indexOf(a) < MARCAS_SOLAS) return temaAntojo(a);
      if (mejor) return temaComercio(mejor.c.n, mejor.c.nombre);
      if (distancia(q, 'mcdonalds') <= 2 || distancia(q, 'macdonalds') <= 2) return temaAntojo(ANTOJOS[0]);
    }
    return null;
  }

  function leerZona(t, conTema) {
    const palabras = t.split(' ');
    for (let largo = Math.min(5, palabras.length); largo >= 1; largo--) for (let i = 0; i + largo <= palabras.length; i++) {
      const z = palabras.slice(i, i + largo).join(' ');
      if (!setZonas.has(z) || VACIAS.has(z)) continue;
      // "san isidro" suelto alcanza; "victoria" o "florida" pueden ser otra cosa: hace falta "en", "de" o que ya haya tema.
      const antes = palabras[i - 1] ?? '';
      if (conTema || ['en', 'por', 'cerca', 'de', 'zona', 'barrio'].includes(antes) || palabras.length === largo) return { z: setZonas.get(z), resto: [...palabras.slice(0, i), ...palabras.slice(i + largo)].join(' ') };
    }
    return null;
  }

  function leerTema(t) {
    const palabras = t.split(' ').filter(Boolean);
    const c = comercioEn(palabras);
    const antojo = antojoDe(t);
    // Un nombre de varias palabras le gana al antojo ("Farmacia del Pueblo"); si no, manda el antojo.
    // Una marca conocida también ("zapatillas nike", "una tele samsung").
    const marca = c?.propia || c && antojo && !antojo.re.test(c.n) && comercios.get(c.n.replace(/ /g, ''))?.bancos.size >= 3;
    if (c && (c.largo > 1 || !antojo || marca)) return { ...temaComercio(c.n, c.nombre), usado: palabras.slice(c.i, c.i + c.largo).join(' ') };
    if (antojo) return { ...temaAntojo(antojo), usado: antojo.re.exec(t)[0] };
    const rubro = RUBROS.find((r) => r.id !== 'otros' && t.includes(normalizar(r.nombre)));
    if (rubro) return { tipo: 'rubro', rubro: rubro.id, nombre: rubro.nombre, usado: normalizar(rubro.nombre) };
    return null;
  }

  /** Promos con esas palabras en el nombre del comercio o en el título (al principio de una palabra). */
  const conTexto = (q) => { const re = new RegExp(`\\b${q}`); return promos.filter((p) => re.test(normalizar(p.comercio)) || re.test(normalizar(p.titulo))); };

  /** Promos de un tema. aprox: no había del antojo exacto y se muestra el rubro. */
  function promosDe(tema, fecha) {
    const viva = (p) => !p.hasta || (p.hasta >= fecha && ultimoDia(p) >= fecha);
    if (!tema) return { lista: promos.filter(viva), aprox: false };
    if (tema.tipo === 'comercio') {
      const l = [];
      for (const c of comercios.values()) if (c.n === tema.n || c.n.startsWith(`${tema.n} `) || c.n.replace(/ /g, '') === tema.n.replace(/ /g, '')) l.push(...c.promos.filter(viva));
      return { lista: l, aprox: false };
    }
    if (tema.tipo === 'texto') return { lista: conTexto(tema.q).filter(viva), aprox: false };
    const a = tema.tipo === 'antojo' ? ANTOJOS[tema.i] : { rubro: tema.rubro };
    if (a.com) {
      const l = [];
      for (const c of comercios.values()) if (a.com.test(c.n)) l.push(...c.promos.filter((p) => viva(p) && (!a.solo || p.rubro === a.solo)));
      if (l.length) return { lista: l, aprox: false };
    }
    return { lista: promos.filter((p) => p.rubro === a.rubro && viva(p)), aprox: Boolean(a.com) };
  }

  const aceptaBanco = (p, ids) => ids.some((id) => (id === p.entidad || loTengo(p, new Set([id]))) && (p.entidad !== 'modo' || id === 'modo' || (p.meta?.bancos ?? []).includes(id)));

  /** Primer día (desde `fecha`) en que se puede usar. */
  function proxima(p, fecha) {
    for (let i = 0; i < 45; i++) { const f = sumarDias(fecha, i); if (estado(p, f).hoy) return f; }
    return null;
  }

  const ahorro = (p, monto) => (p.descuentoPct ? Math.min(monto * p.descuentoPct / 100, p.tope?.monto ?? Infinity) : 0);
  const SOLO_HOY = /\bcualquier dia\b|\bque dia es mejor\b|\bcual era el dia\b|\bque dia era\b|\bdia que (?:me )?conviene\b|\bsolo (?:es |por |para )?hoy\b|\btodos los dias\b|\b(?:todo|solo) el (?:finde|fin de semana|mes)\b|\bque dias?\b|\bcual es el (?:mejor )?dia\b/;
  const RESTRICTIVOS = new Set(['nuevos', 'sueldo', 'jubilados', 'segmento']);
  let bancosDichos = new Set(); // los bancos que nombró o marcó, en la búsqueda en curso
  function puntos(x, ctx, unico, conFama = !unico) {
    const { p } = x;
    // MODO de un banco que no sabemos si tiene: nunca antes que una que seguro puede usar.
    const ajeno = soloBancos(p) && !p.meta.bancos.some((b) => bancosDichos.has(b)) ? 200 : 0;
    const deOtra = ctx.tema?.nombre === 'farmacia' && /perfum|^gloss|juleriaque|[oó]ptica|tienda bna/i.test(p.comercio) ? 45 : 0; // una perfumería no es lo que busca quien va con una receta
    const noDice = (ctx.debito || ctx.sinCredito) && !CLUBES.has(p.entidad) && !p.medios?.some((m) => SIN_CREDITO.test(m)) ? 100 : 0; // después de las que sí van sin crédito
    const limita = deOtra + noDice + (/\bsuscripci[oó]n/i.test(p.titulo ?? '') ? 30 : 0) + (!x.exclusiva && p.requisitos?.some((r) => RESTRICTIVOS.has(r.tipo)) ? 30 : 0);
    const generico = /^(?:comercios?|locales|tiendas?|supermercados?|consulta)\b.*adherid|^consult|que acepten/i.test(p.comercio) ? 25 : 0;
    const base = ctx.monto ? ahorro(p, ctx.monto) / ctx.monto * 100 : p.descuentoPct ? Math.min(p.descuentoPct, 60) : Math.min((p.cuotas ?? 0), 24) / 2;
    return base - ajeno - limita - generico + (conFama ? Math.min(fama(p), 10) * 4 : 0) - (!p.descuentoPct && !p.cuotas ? 5 : 0);
  }

  function elegir(ctx, op) {
    const { lista: completa, aprox } = promosDe(ctx.tema, ctx.fecha);
    const lista = ANTOJOS[ctx.menos]?.com ? completa.filter((p) => !ANTOJOS[ctx.menos].com.test(normalizar(p.comercio))) : completa;
    const mios = new Set([...op.bancos, ...ctx.mios]);
    const vistas = new Set();
    const todas = [];
    for (const p of lista) {
      if (!p) continue;
      if (ctx.con.length && !aceptaBanco(p, ctx.con)) continue;
      if (ctx.sin.includes(p.entidad) || ctx.nunca.includes(p.entidad)) continue;
      if (ctx.soloCuotas && !p.cuotas) continue;
      if (ctx.dosPorUno && !/\b2 ?x ?1\b/i.test(`${p.titulo} ${p.condiciones ?? ''}`)) continue;
      if (ctx.minPct && !(p.descuentoPct >= ctx.minPct)) continue;
      if (ctx.minCuotas && !(p.cuotas >= ctx.minCuotas)) continue;
      if (ctx.sinTope && p.avisoTope !== 'sin') continue;
      if ((ctx.debito || ctx.sinCredito) && conCredito(p)) continue;
      const k = claveVisible(p);
      if (vistas.has(k)) continue;
      vistas.add(k);
      const est = estado(p, ctx.fecha);
      // Si nombró el banco no importa si lo marcó, pero sí si cargó que no tiene la tarjeta que pide.
      const mio = comoLoTengo(p, ctx.con.length ? new Set(ctx.con) : mios, op.tarjetas);
      todas.push({ p, est, ...mio, ...(ctx.con.length && !mio.falta ? { tengo: null } : {}), dia: est.hoy ? ctx.fecha : null });
    }
    // Un solo comercio: todas sus promos. Un antojo o rubro: la mejor de cada comercio.
    const unico = esMarca(ctx.tema);
    bancosDichos = new Set([...mios, ...ctx.con]);
    for (const x of todas) x.pts = puntos(x, ctx, unico);
    todas.sort((a, b) => b.pts - a.pts);
    const variar = (l) => {
      if (unico) return l;
      const c = new Set();
      return l.filter((x) => { const k = compacto(x.p.comercio); return !c.has(k) && c.add(k); });
    };
    // Los conocidos van primero; entre los que se muestran, gana el que más descuenta.
    const porValor = (l) => (unico ? l : [...l.slice(0, POR_TANDA).sort((a, b) => puntos(b, ctx, unico, false) - puntos(a, ctx, unico, false)), ...l.slice(POR_TANDA)]);
    const mias = todas.filter((x) => x.tengo !== false);
    const hoy = porValor(variar(mias.filter((x) => x.est.hoy)));
    const despues = mias.filter((x) => !x.est.hoy);
    if (!hoy.length) for (const x of despues) x.dia = proxima(x.p, ctx.fecha);
    const luego = variar(despues.filter((x) => hoy.length || x.dia).sort((a, b) => (a.dia ?? '').localeCompare(b.dia ?? '') || b.pts - a.pts));
    const ajenas = porValor(variar(todas.filter((x) => x.tengo === false && x.est.hoy)));
    return { todas, hoy, luego, ajenas, aprox, unico };
  }

  // ---------- Contestar ----------
  const cuandoTxt = (f, hoy) => (f === hoy ? 'hoy' : f === sumarDias(hoy, 1) ? 'mañana' : `el ${DIAS_LARGOS[diaSemana(f) - 1]} ${fechaCorta(f)}${f > sumarDias(hoy, 180) ? `/${f.slice(0, 4)}` : ''}`);
  const que = (p) => (p.descuentoPct === 100 ? 'gratis' : [p.descuentoPct ? `${p.descuentoPct}%` : '', p.cuotas ? `${p.cuotas} cuotas sin interés` : ''].filter(Boolean).join(' y ')) || p.titulo;
  const mostrar = (x) => ({ ...presentar(x), ...(x.dia ? { usarEl: x.dia } : {}) });
  const enTema = (tema) => (!tema ? '' : esMarca(tema) ? ` en ${tema.nombre}` : ` para ${tema.nombre.toLowerCase()}`);
  const listar = (ids) => ids.map(nombreDe).join(', ').replace(/, ([^,]+)$/, ' y $1');
  const urlOk = (u) => /^https?:\/\//.test(u ?? '');
  const digoAdheridos = (p) => /(?:locales|comercios|sucursales|tiendas) adherid/i.test(`${p.titulo} ${p.condiciones ?? ''}`);

  /** Locales adheridos de una promo, cerca de la ubicación o en la zona pedida. */
  async function localesDe(p, ctx, op) {
    if (!p.locales) return null;
    const l = await op.traerLocales?.(p.locales.a).catch(() => null);
    if (!l?.length) return null;
    const fila = ([dir, loc, prov, lat, lon], d) => ({ dir, zona: [loc, loc !== prov ? prov : ''].filter(Boolean).join(', '), ...(lat !== null ? { lat, lon } : {}), ...(d !== undefined ? { km: Math.round(d * 10) / 10 } : {}) });
    const base = { comercio: p.comercio, banco: nombreDe(p.entidad), total: l.length };
    if (ctx.zona) {
      const z = normalizar(ctx.zona);
      const caba = /^(?:caba|capital|capital federal|ciudad autonoma(?: de)? buenos aires|ciudad de buenos aires)$/.test(z);
      const oficial = OFICIAL[z] ?? z;
      const re = new RegExp(`\\b${oficial}\\b`);
      // Se mira la localidad, no la calle: "Belgrano" no es "Av. Belgrano 1696, Monserrat".
      const lugar = (x) => normalizar([x[1], x[2], ...x[0].split(',').slice(1)].join(' '));
      const en = l.filter((x) => (caba ? /capital federal|ciudad autonoma|\bcaba\b/.test(lugar(x)) : re.test(lugar(x))))
        .sort((a, b) => Number(normalizar(b[1]) === oficial) - Number(normalizar(a[1]) === oficial));
      return { ...base, zona: ctx.zona, enZona: en.length, lista: en.slice(0, 40).map((x) => fila(x)) };
    }
    if (op.ubicacion) {
      const cerca = l.filter((x) => x[3] !== null).map((x) => [x, km(op.ubicacion, { lat: x[3], lon: x[4] })]).sort((a, b) => a[1] - b[1]).slice(0, 8);
      const aprox = Boolean(op.ubicacion.nombre); // es el centro de su barrio, no donde está parado
      if (cerca.length) return { ...base, cerca: true, aprox, lista: cerca.map(([x, d]) => fila(x, d)) };
    }
    return { ...base, lista: l.length <= 6 ? l.map((x) => fila(x)) : [], pedirZona: l.length > 6 };
  }

  const simple = (texto, chips = SUGERENCIAS, extra = {}) => ({ texto, promos: [], locales: null, enlaces: [], chips, ...extra });

  const sacarFiltros = (ctx) => Object.assign(ctx, { minPct: 0, minCuotas: 0, sinTope: false, debito: false, dosPorUno: false });
  const decirFiltros = (c) => [c.dosPorUno ? ' 2x1' : '', c.minPct === 100 ? ' gratis' : c.minPct ? ` de ${c.minPct}% o más` : '', c.minCuotas ? ` en ${c.minCuotas} cuotas o más` : '', c.sinTope ? ' sin tope' : '', c.debito || c.sinCredito ? ' sin tarjeta de crédito' : ''].filter(Boolean).join(',');
  // "Sin tope" solo si la promo lo dice (avisoTope sale de sus condiciones al armar la web).
  const noInforma = (p) => (p.avisoTope === 'sin' ? 'Sin tope' : p.avisoTope === 'letra' ? 'El tope está en las condiciones' : 'El banco no informa el tope');
  const siNoHay = (p) => (p.avisoTope === 'sin' ? '' : ', si no tiene tope: el banco no lo informa');
  const vistasDe = (ctx) => ctx.ids.map((id) => promos.find((p) => p.id === id)).filter(Boolean);
  const listaY = (l) => [...new Set(l)].join(', ').replace(/, ([^,]+)$/, ' y $1');
  const detalle = (p, op) => { const u = ultimoDia(p); const f = proxima(p, op.hoy); return `**${que(p)}** en ${p.comercio} con ${quienDe(p)}. ${[f ? `Se usa ${cuandoTxt(f, op.hoy)}` : '', p.tope?.monto ? `tope ${pesos(p.tope.monto)}` : p.descuentoPct ? noInforma(p).toLowerCase() : '', u ? `último día: ${cuandoTxt(u, op.hoy)}` : ''].filter(Boolean).join('; ')}.`; };

  /** "¿mac o burger king?": la mejor de cada uno, y cuál conviene. */
  function comparar(temas, ctx, op, { fecha, bancos, monto, sigue, minCuotas = 0 }) {
    if (!sigue && !temas.some((x) => x.nombre === ctx.tema?.nombre)) { ctx.fecha = null; ctx.con = []; ctx.sin = []; ctx.monto = null; }
    ctx.comparando = true;
    ctx.comparo = temas.map(({ usado, i, ...x }) => (x.tipo === 'antojo' ? { ...x, i } : x));
    sacarFiltros(ctx); ctx.soloCuotas = false; ctx.zona = ''; ctx.pidioZona = false; ctx.foco = null;
    ctx.fecha = fecha || (ctx.fecha && ctx.fecha >= op.hoy ? ctx.fecha : op.hoy);
    if (bancos.con.length) ctx.con = bancos.con;
    if (bancos.sin.length) ctx.sin = bancos.sin;
    // Cada compra con su monto y su banco. Si ahora dice un solo monto, vale para todas.
    const propios = temas.some((x) => x.monto) && !monto;
    if (monto) { ctx.monto = monto; for (const x of ctx.comparo) delete x.monto; }
    if (bancos.con.length && !temas.some((x) => x.con)) for (const x of ctx.comparo) delete x.con;
    const suyo = (tema) => ({ ...ctx, tema, ...(propios ? { monto: tema.monto ?? null } : {}), ...(tema.con ? { con: tema.con } : {}), ...(tema.fecha ? { fecha: tema.fecha } : {}) });
    ctx.minCuotas = minCuotas;
    const hay = temas.map((tema) => { const r = elegir(suyo(tema), op); const libre = r.todas.length ? null : elegir({ ...suyo(tema), con: [], sin: [] }, op); return { tema, x: r.hoy[0] ?? r.luego[0], ajena: r.ajenas[0] ?? libre?.hoy[0] ?? libre?.ajenas[0] }; });
    const con = hay.filter((h) => h.x).sort((a, b) => a.x.dia.localeCompare(b.x.dia) || puntos(b.x, suyo(b.tema), true) - puntos(a.x, suyo(a.tema), true));
    const lineas = hay.map(({ tema, x, ajena }) => `${tema.nombre[0].toUpperCase()}${tema.nombre.slice(1)}: ${x ? `**${que(x.p)}**${esMarca(tema) ? '' : ` en ${x.p.comercio}`} con ${quienDe(x.p)}, ${cuandoTxt(x.dia, op.hoy)}${suyo(tema).monto && x.p.descuentoPct ? ` (gastando ${pesos(suyo(tema).monto)}, ahorrás ${pesos(ahorro(x.p, suyo(tema).monto))}${!x.p.tope?.monto ? ' si no tiene tope' : suyo(tema).monto * x.p.descuentoPct / 100 > x.p.tope.monto ? ', llegás al tope' : ''})` : ''}` : ajena ? `nada con ${(tema.con ?? ctx.con).length ? listar(tema.con ?? ctx.con) : 'tus bancos'}; hay ${que(ajena.p)} con ${nombreDe(ajena.p.entidad)}` : 'no encontré promos'}.`);
    const muestro = con.length ? con.map((h) => h.x) : hay.filter((h) => h.ajena).map((h) => h.ajena);
    ctx.tema = { ...(con[0] ?? hay[0]).tema }; delete ctx.tema.usado;
    if (propios) {
      ctx.monto = (con[0] ?? hay[0]).tema.monto ?? null;
      const conPct = con.filter((h) => h.tema.monto && h.x.p.descuentoPct);
      if (conPct.length > 1) lineas.push(`En total ahorrás **${pesos(conPct.reduce((s, h) => s + ahorro(h.x.p, h.tema.monto), 0))}**${conPct.every((h) => h.x.p.tope?.monto || h.x.p.avisoTope === 'sin') ? '' : ', si no hay topes que el banco no informe'}.`);
    }
    ctx.ids = muestro.map((x) => x.p.id); ctx.vistos = [...ctx.ids];
    const vacios = ctx.con.length > 1 && con.length ? ctx.con.filter((b) => temas.every((tema) => !elegir({ ...ctx, tema, con: [b] }, op).todas.length)) : [];
    if (vacios.length) lineas.push(`Con ${listar(vacios)} no encontré nada para eso.`);
    return { texto: `${lineas.join(' ')}${propios ? '' : con.length > 1 && con[0].x.p.id === con[1].x.p.id ? ` Es la misma promo${/rappi|pedidos ?ya/i.test(con[0].x.p.comercio) ? ': se usa pidiendo por la app, no en el local' : ''}.` : con.length < 2 || new Set(con.map((h) => `${esMarca(h.tema)}${esMarca(h.tema) ? '' : h.x.p.rubro}`)).size > 1 ? '' : con[0].x.dia === con[1].x.dia && que(con[0].x.p) === que(con[1].x.p) ? ' Están parejas: elegí la que te quede más cómoda.' : ` Te conviene **${con[0].tema.nombre}**.`}`, promos: [...new Map(muestro.map((x) => [x.p.id, x])).values()].map(mostrar), locales: null, enlaces: [], chips: muestro.length ? ['¿Y mañana?', '¿Qué tope tiene?', '¿Hasta cuándo?'] : SUGERENCIAS };
  }

  /** "¿y en X qué día?": nombra algo que no conozco, así que no habla de lo que ya mostré. */
  const preguntaPorOtro = (t) => /\bque dias?\b/.test(t) && t.split(' ').some((w) => w.length > 2 && !VACIAS.has(w) && !/^(?:dias?|finde|fin|nada)$/.test(w));

  /** Sobre una promo ya mostrada: tope, vencimiento, qué pide, locales, link. */
  async function sobreLaPromo(t, ctx, op, n) {
    const previas = ctx.ids.map((id) => promos.find((p) => p.id === id)).filter(Boolean);
    if (!previas.length) return null;
    const orden = [/\bprimer[ao]?\b|(?:^|\b(?:la|el|opcion|numero) )1$/, /\bsegund[ao]\b|(?:^|\b(?:la|el|opcion|numero) )2$/, /\btercer[ao]?\b|(?:^|\b(?:la|el|opcion|numero) )3$/, /\bcuart[ao]\b|(?:^|\b(?:la|el|opcion|numero) )4$/].findIndex((re) => re.test(t));
    const p = previas[/\bultim[ao]\b/.test(t) ? previas.length - 1 : orden >= 0 ? orden : n.con.length ? previas.findIndex((x) => aceptaBanco(x, n.con)) : Math.max(0, previas.findIndex((x) => x.id === ctx.foco))];
    if (!p) return null;
    ctx.foco = p.id;
    const soloOrden = /^(?:y )?(?:(?:la|el|dame|quiero|contame|mostrame|de) )*(?:primer[ao]?|segund[ao]|tercer[ao]?|cuart[ao]|ultim[ao]|[1-4])$/.test(t);
    if (!SOLO_HOY.test(t) && /\b(?:cual|que) (?:me )?conviene\b|\bcual (?:es (?:la )?)?mejor\b|\bcual (?:elijo|uso)\b/.test(t)) return simple(`${op.bancos.length && !aceptaBanco(previas[0], op.bancos) && previas[0].entidad !== SIN_BANCO ? 'Con tus bancos no hay ninguna de esas. De las otras, la' : 'La'} que más conviene es ${detalle(previas[0], op)}${leerMonto(t) && previas[0].descuentoPct ? ` Gastando ${pesos(leerMonto(t))}, te ahorrás **${pesos(ahorro(previas[0], leerMonto(t)))}**.` : ''}`, ['¿Qué locales?', '¿Hasta cuándo?', '¿Qué tope tiene?']);
    if (soloOrden) return simple(detalle(p, op), ['¿Qué locales?', '¿Hasta cuándo?', '¿Qué tope tiene?']);
    const misMedios = [...op.bancos, ...ctx.mios];
    const mio = comoLoTengo(p, new Set(misMedios), op.tarjetas);
    const quien = `**${que(p)}** en ${p.comercio} con ${quienDe(p)}${mio.falta ? ` (${minuscula(mio.falta)}, y en tu perfil no figura)` : mio.tengo === false ? ' (no figura entre tus bancos)' : ''}`;
    if (/\bdebito\b/.test(t) && !/\bcredito (?:o|y|u) (?:de |con )?debito\b|\bdebito (?:o|y|u) (?:de |con )?credito\b/.test(t) && conCredito(p)) return simple(`${quien} pide tarjeta de crédito: **con débito no vale**. Si querés, busco las que aceptan débito.`, ['Con débito', '¿Qué condiciones tiene?']);
    const conTope = p.tope?.monto || orden >= 0 ? [] : previas.filter((x) => x.id !== p.id && x.tope?.monto);
    const otrosTopes = conTope.length ? ` De las otras que te mostré: ${[...new Set(conTope.map((x) => `${x.comercio} con ${nombreDe(x.entidad)}, ${pesos(x.tope.monto)}${x.tope.frecuencia ? ` (${x.tope.frecuencia.toLowerCase()})` : ''}`))].join('; ')}.` : '';
    if (SOLO_HOY.test(t) && !preguntaPorOtro(t)) { const u = ultimoDia(p); const ds = p.dias?.length && p.dias.length < 7 ? `los ${p.dias.map((d) => DIAS_LARGOS[d - 1]).join(', ').replace(/, ([^,]+)$/, ' y $1')}` : 'todos los días'; return simple(`${quien} vale ${ds}${u ? `, hasta ${cuandoTxt(u, op.hoy)}` : ''}.${/\btope\b/.test(t) ? ` ${p.tope?.monto ? `El tope es ${pesos(p.tope.monto)}${p.tope.frecuencia ? ` (${p.tope.frecuencia.toLowerCase()})` : ''}: si gastás más, el resto lo pagás a precio normal.` : `${noInforma(p)}.`}${otrosTopes}` : ''}`, ['¿Qué locales?', '¿Hasta cuándo?', '¿Qué tope tiene?']); }
    const enlace = p.url ? [{ texto: `Ver en la página de ${nombreDe(p.entidad)}`, url: p.url }] : [];
    const chips = ['¿Qué locales?', '¿Hasta cuándo?', '¿Qué tope tiene?'];
    if (/\b(?:mentira|es (?:verdad|posta|cierto|seguro|confiable)|de verdad)\b/.test(t)) return simple(`${quien}: lo publica el banco, pero las promos cambian. Confirmalo ahí antes de pagar:`, chips, { enlaces: enlace });
    if (/\b(?:link|pagina|web|oficial|publicacion|sitio)\b/.test(t)) return simple(p.url ? `Esta es la publicación del banco de ${quien}:` : `${quien}: el banco no publica un link para esta promo.`, [], { enlaces: enlace });
    if (/\btopes?\b/.test(t) && /\brepet\w+|\bcada un[oa]\b|\btodos los topes\b/.test(t)) return simple(`Los topes de lo que te mostré: ${previas.map((x) => `**${x.comercio}** con ${nombreDe(x.entidad)}, ${x.tope?.monto ? `${pesos(x.tope.monto)}${x.tope.frecuencia ? ` (${x.tope.frecuencia.toLowerCase()})` : ''}` : x.avisoTope === 'sin' ? 'sin tope' : 'el banco no lo informa'}`).join('; ')}.`, chips);
    const frec = p.tope?.frecuencia ?? '';
    const porCompra = p.tope?.monto && /\bpor compra\b/.test(t) && !/compra|operaci|transacc/i.test(frec) ? (/diari|seman|mensu|vigencia/i.test(frec) ? ` No es por compra: es el total ${/mensu/i.test(frec) ? 'del mes' : /seman/i.test(frec) ? 'de la semana' : /diari/i.test(frec) ? 'del día' : 'de toda la promo'}.` : ' El banco no aclara si es por compra o por mes.') : '';
    if (/\btope\b|\bmax(?:imo)?\b|\bpor (?:compra|mes|dia) o por\b|\bcuanto (?:me )?(?:devuelven|descuentan|reintegran)\b(?!.*\bcomo mucho\b)/.test(t)) return simple(`${p.tope?.monto ? `${quien} tiene un tope de **${pesos(p.tope.monto)}**${/diari|seman|mensu|compra|vigencia|operaci|transacc/i.test(p.tope.frecuencia ?? '') ? ` (${p.tope.frecuencia.toLowerCase()})` : ''}.${p.descuentoPct ? ` Lo aprovechás entero gastando ${pesos(p.tope.monto / p.descuentoPct * 100)}.` : ''}${porCompra}` : p.avisoTope === 'sin' ? `${quien} **no tiene tope**, según sus condiciones.` : p.avisoTope === 'letra' ? `${quien} tiene tope, pero no pude leer el monto: miralo en las condiciones.` : `El banco no informa el tope de ${quien}.${otrosTopes}`}${/\bpor (?:compra|mes) o (?:por )?(?:compra|mes)\b/.test(t) && !/No es por compra/.test(porCompra) ? ' Por compra: el límite vale cada vez que pagás. Por mes: es el total de todas tus compras del mes.' : ''}${/\bvence\b|\bhasta cuando\b/.test(t) && ultimoDia(p) ? ` El último día es ${cuandoTxt(ultimoDia(p), op.hoy)}.` : ''}`, chips.slice(0, 2));
    if (/\bcomo mucho\b/.test(t) && p.descuentoPct) { const m = leerMonto(t) || ctx.monto; return simple(`${m ? `Gastando ${pesos(m)} con ${quien}, te devuelven **${pesos(ahorro(p, m))}**` : `Con ${quien}`}${p.tope?.monto ? `. El tope es ${pesos(p.tope.monto)}` : p.avisoTope === 'sin' ? ': no tiene tope' : `${m ? ', si no tiene tope' : ''}: el banco no lo informa`}.`, chips); }
    if (/\b(?:hasta cuando|vence|vencimiento|termina|vigencia)\b/.test(t)) { const u = ultimoDia(p); return simple(u ? `${quien}: el último día para usarla es **${cuandoTxt(u, op.hoy)}**.${/\bhoy\b/.test(t) && proxima(p, op.hoy) > op.hoy ? ` Ojo: hoy no vale, recién ${cuandoTxt(proxima(p, op.hoy), op.hoy)}.` : ''}` : `El banco no publica fecha de fin para ${quien}.`, [chips[0], chips[2]]); }
    if (/\b(?:como (?:la |lo |se )?(?:uso|usa|usar|pago|hago|funciona|es)|condicion\w*|requisitos?|letra chica|pide|piden|necesito|medios?|explicame|detalles?)\b/.test(t)) {
      const pide = [...(p.tarjeta ? [textoPide(p.tarjeta).replace(/^Pide /, '')] : []), ...(p.requisitos ?? []).map((r) => r.texto.toLowerCase())];
      const partes = [`${quien[0].toUpperCase()}${quien.slice(1)}.`, pide.length ? `Pide: ${pide.join('; ')}.` : '', p.condiciones ? `Dice el banco: “${p.condiciones}”` : pide.length ? '' : 'El banco no publica más condiciones.'];
      return simple(partes.filter(Boolean).join(' '), chips.slice(0, 2), { enlaces: p.condiciones ? [] : enlace });
    }
    return null;
  }

  async function responder(entrada, previo = null, opciones = {}) {
    const op = { bancos: [], ...opciones };
    const crudo = conPalabras(String(entrada ?? '').slice(0, LARGO_MAX)).replace(/\bma(?:ni|ny)ana\b/gi, 'mañana').replace(/\b(?:por|en|cerca de|de) (?:mi (?:barrio|zona|casa)|aca cerca|aca)\b|\bpor aca\b/gi, 'cerca mio');
    const ctx = { ...nuevoCtx(), ...(previo ?? {}) };
    const fin = (r) => {
      if (r.promos?.length && ctx.tema && ctx.ids.length) ctx.memoria = [{ tema: ctx.tema, ids: ctx.ids }, ...(ctx.memoria ?? []).filter((x) => x.tema.nombre !== ctx.tema.nombre)].slice(0, 6);
      return { ...r, ctx };
    };
    if (pareceTarjeta(crudo)) return fin(simple('Eso parece un número de tarjeta o de cuenta. **No me lo pases**: no lo necesito y no lo guardé. Decime solo el nombre del banco.', ['Promos con Galicia', 'Promos con Mercado Pago']));
    // "sin importar el banco": se mira todo, no solo lo suyo.
    const SIN_IMPORTAR = /\b(?:sin importar|no (?:me )?importa|da igual|me da lo mismo)(?: de)?(?: (?:que|qu[eé]|cu[aá]l|el))? banco\b|\bcualquier banco\b|\b(?:el )?banco que sea\b/gi;
    const todoBanco = SIN_IMPORTAR.test(crudo);
    if (todoBanco) { op.bancos = []; ctx.con = []; ctx.sin = []; ctx.mios = []; }
    // "no quiero hamburguesa, quiero pizza": lo que no quiere no se busca.
    let limpio = crudo.replace(/<[^>]*>/g, ' ').replace(/\b(?:el|la|los|las) (?:de |del )?[^,.;]{2,25}? no me (?:sirven?|gustan?|interesan?)\b/gi, ' ')
      .replace(/\b(?:el|la|lo) (?:de |del )?[^,.;]{2,25}? ya (?:lo|la) us[eé](?![\p{L}])(?: (?:ayer|anoche|hoy|la semana pasada|el mes pasado|este mes))?/giu, ' ')
      .replace(/\b(?:porque |xq |pq |que )?me (?:pagan|depositan)(?: el sueldo| la jubilaci[oó]n)?\b/gi, ' ')
      .replace(/\b(?:(?:ya )?no )?(?:manejo|entiendo|s[eé] usar|uso)(?: \w+){0,2} (?:el |del )(?:celular|celu|tel[eé]fono)(?: \w+)?/gi, ' ')
      .replace(/\b(?:por|x|en|con) (?:la )?app,? (?:y )?no (?:en|por|para) el local\b/gi, ' por app ').replace(/(^|[,.;] ?)[\p{L}]+(?: [\p{L}]+)? no me (?:interesan?|gustan?)\b/giu, '$1 ').replace(/,? ?\bsino no me sirve\b/gi, ' ').replace(/\b(?:ya )?no (?:quiero|me gustan?|busco|necesito|me interesan?|tengo ganas de)\b(?! (?:gastar|pagar|usar))[^,.;]*?(?=[,.;]|\s+(?:pero|sino|mejor|quiero|busco|prefiero)\b|$)/gi, ' ')
      .replace(/\b(?:el|la|los|las) (?:de |del )?[^,.;]{2,25}? no me (?:sirven?|gustan?|interesan?)\b/gi, ' ');
    if (todoBanco) {
      limpio = limpio.replace(SIN_IMPORTAR, ' ').replace(/\b(?:dame|mostrame|quiero|busco|decime)?\s*(?:el|la|lo|las|los) (?:que )?(?:sean? |es |son )?(?:el |la )?mejor(?:es)?\b/gi, ' ');
      const n = ctx.tema?.nombre;
      if (n && !leerTema(normalizar(limpio)) && (ctx.tema.tipo === 'comercio' || antojoDe(normalizar(n))?.nombre === n)) limpio = `${n} ${limpio}`;
    }
    limpio = limpio.replace(SIN_IMPORTAR, ' ')
      .replace(/\b(?:porque |pq |xq )?(?:ayer|anoche|la semana pasada|el mes pasado) (?:la |lo )?vi(?![\p{L}])[^,.;?]*/giu, ' ')
      .replace(/\b(?:ah,? )?no,? (?:para |es )?(?:el|los) (?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?)(?=[ ,]+(?:sino |mejor )?(?:para )?(?:el|los) (?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?))/gi, ' ')
      .replace(/(\b(?:naranja(?: x)?|bbva|macro|galicia|santander|modo|ual[aá]|naci[oó]n|provincia|mercado pago)),? (?:y )?no (?:con |de |el |era )?(?=(?:banco )?(?:naranja(?: x)?|bbva|macro|galicia|santander|modo|ual[aá]|naci[oó]n|provincia|mercado pago)\b)/gi, '$1 sin ')
      .replace(/\bdeli[bv]er[iy]\b/gi, 'delivery').replace(/\b(delivery),? (?:y )?no (?:en |para |por )?(?:el )?local\b/gi, '$1')
      .replace(/\b(?:el )?(?:finde|fin de semana)(?: (?:x|por|a|de) la noche)? o (?:entre |en )?(?:la )?semana\b/gi, ' ')
      .replace(/\bentre semana\b/gi, ' ');
    // "no quiero Adidas", después de comparar dos: sigue con la otra.
    const descartadas = (ctx.comparo ?? []).filter((x) => new RegExp(`\\bno (?:quiero|me gustan?|me sirven?) (?:el |la |las |los )?${normalizar(x.nombre)}\\b`).test(normalizar(crudo)));
    if (descartadas.length && descartadas.length < ctx.comparo.length && !ctx.comparando) limpio = ctx.comparo.filter((x) => !descartadas.includes(x)).map((x) => x.nombre).join(' o ');
    limpio = limpio.replace(/\b(?:la|lo) vi (?:ayer|anoche|(?:la semana|el mes|el año) pasad[oa]|hace [\p{L}\d]+ [\p{L}]+)/giu, ' ');
    limpio = limpio.replace(/\b(?:7|seven)[ -]?eleven\b/gi, 'seven eleven').replace(/\b(?:porque |pq |xq )?(?:ayer|anoche|la semana pasada) (?:me )?(?:gast[eé]|compr[eé]|fui|pagu[eé]|us[eé]|ped[ií]|cen[eé]|cargu[eé])(?![\p{L}])[^,.;]*?(?=[,.;]|\s+y\s|$)/giu, ' ');
    limpio = limpio.replace(/\b(?:porque |pq |pero )?(?:el|los) (?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?) no (?:puedo|voy|me sirve|me queda)(?: bien)?/gi, ' ');
    limpio = limpio.replace(/\b(?:pero )?no (?:de|para|es) (?:el |la )?delivery\b|\b(?:en vez|en lugar) del? [\p{L}]+/giu, ' ').replace(/\b(descuentos?|promos?|beneficios?|los|las|algo|nada) de (?:la )?provincia\b/gi, '$1 con banco provincia');
    // "el jueves, o no, el viernes": vale el último. "el de hamburguesas no, ese lo busco mañana": no se busca.
    const diaNo = /\bno me (?:sirve|queda)(?: bien)? (?:el|los) ((?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?))/i.exec(limpio)?.[1];
    limpio = limpio.replace(/\b(?:el )?(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?),? (?:o no|no|digo|perd[oó]n),? (?:mejor )?(?=(?:el )?(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?))/gi, ' ')
      .replace(/\bno me (?:sirve|queda)(?: bien)? (?:el|los) (?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?)/gi, ' ')
      .replace(/\b(?:el|la|los|las) (?:de |del )?[^,.;?]{2,25}? no,? (?:es[eao]|es[ao]s)\b[^,.;?]*/gi, ' ')
      .replace(/\btengo (?:facu(?:ltad)?|clases?|laburo|trabajo|turno|m[eé]dico)\b|\b(?:que|cuando) cobro\b/gi, ' ')
      .replace(/^\s*(?:ah,? )?(?:y )?otra cosa[,:]? (?=\S+ \S)/i, ' ');
    if (/\bsuper(?:mercados?)?\b/i.test(limpio) && /\bcomprar\b/i.test(limpio)) limpio = limpio.replace(/\b(?:la |las cosas de la )?(?:carne|verduler[ií]a|carnicer[ií]a|verduras?|frutas?)\b/gi, ' ');
    limpio = limpio.replace(/\b(?:desde|de) (?:ayer|anoche|anteayer)\b/gi, ' ')
      .replace(/\b(?:x |por )?rapi\b/gi, ' rappi ').replace(/\b(?:x |por )?pedidos? ?ya\b/gi, ' pedidosya ')
      .replace(/\bmi (?:flac[ao]|novi[ao]|espos[ao]|marido|mujer|amig[ao]|herman[ao]|prim[ao])(?: (?:la|el|que es))? de [\p{L}]+/giu, ' ')
      .replace(/(?<=\p{L}.*)\bo solo (?:con )?(?:la |el )?(?:tarjeta )?(?:naranja(?: x)?|bbva|macro|galicia|santander|modo|ual[aá]|naci[oó]n|provincia|mercado pago)\b/giu, ' ')
      .replace(/\ben el d[ií]a(?=\s*(?:\?|,|$| y (?:en|a)\b| o (?:en|a)\b))/gi, 'en super dia');
    const debaja = /\b(?:el |la )?([\p{L}]+(?: [\p{L}]+)?) (?:ya )?(?:lo|la) (?:di de baja|cancel[eé]|cerr[eé])(?![\p{L}])[^,.;]*/iu.exec(limpio);
    if (debaja && leerBancos(normalizar(debaja[1])).con.length) limpio = limpio.replace(debaja[0], ` no tengo ${debaja[1]} `);
    limpio = limpio.replace(/\bni (?:la |el |una? )?[\p{L}]+(?:,? ni (?:la |el |una? )?[\p{L}]+)+/giu, ' ').replace(/\b(?:las )?cosas de internet\b/gi, ' ').replace(/\ben [\p{L}]+ no (?:la|lo) tengo\b/giu, ' ')
      .replace(/\b(?:de \d{1,2} a \d{1,2}(?: ?hs)?)?(?: y)? ?(?:llego|estoy|termino|quedo) (?:muert[oa]|cansad[oa]|fusilad[oa])\b/gi, ' ');
    limpio = limpio.replace(/\b(?:porque |pq )?(?:tengo|tenemos) (?:q|que) ir (?:al?|a la) (?:cumple\w*|casamiento|fiesta|m[eé]dico|trabajo|facu\w*)(?: de (?:mi |un |una )?[\p{L}]+)?/giu, ' ')
      .replace(/\b(?:que )?no (?:sea|sean|tenga|quiero)(?: un| el)? 2 ?x ?1\b(?: (?:ni|o) (?:con )?tope(?: de [\d.]+(?: ?(?:mil|k|lucas))?)?)?/gi, ' ')
      .replace(/\b(?:casi |esta |est[aá] )?(?:al|en el) l[ií]mite\b/gi, ' ')
      .replace(/\bo solo (?:para|en) (?:(?:la )?(?:comida|alimentos|cosas de [^,.;?]*)|(?:el |los )?super[^,.;?]*)/gi, ' ')
      .replace(/^(.*\b(?:entonces|o sea|si entend[ií] bien|es as[ií])\b.{15,}?),? no\s*\?*\s*$/iu, '$1');
    const noSea = /\bque no sean? (?:un |una |de |el |la )?([\p{L}]+)/iu.exec(limpio);
    const iMenos = noSea ? ANTOJOS.indexOf(antojoDe(normalizar(noSea[1]))) : -1;
    if (iMenos >= 0) {
      limpio = limpio.replace(noSea[0], ' ');
      const deEso = ctx.tema && (ctx.tema.i === iMenos || ANTOJOS[iMenos].com?.test(ctx.tema.n ?? ''));
      if (deEso && ANTOJOS[iMenos].rubro === 'gastronomia') limpio = 'algo para comer';
    }
    limpio = limpio.replace(/^\s*(?:no,? ){1,3}(?=con [\p{L} ]{3,15} mejor)/iu, '').replace(/\bmañ(?![\p{L}])/giu, 'mañana').replace(/\ben [\p{L}]+(?: ?\.{2,}|,)? ?no,? mejor (?=en )/giu, ' ')
      .replace(/\b((?:naranja(?: x)?|bbva|macro|galicia|santander|modo|ual[aá]|naci[oó]n|provincia|mercado pago)) no (?:me )?(?:sirve|anda|funciona)\b/gi, ' sin $1 ').replace(/\b(?:(?:la|el) de la esquina )?no es (?:un |una )?(?:farmacity|coto|d[ií]a|carrefour|jumbo|disco|vea|chango ?mas)\b/gi, ' ')
      .replace(/\b(?:de|a) la (?:vuelta|esquina)(?: de (?:mi )?casa)?\b/gi, ' ').replace(/\b(con|hacen|dan) el (10|15|20|25|30|35|40|50)\b(?! de|\/)/gi, '$1 $2%')
      .replace(/\b(?:lo de )?(?:banco )?[\p{L}]+ lo uso el (?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo) y\b/giu, ' ')
      .replace(/,? ?\bno (?:el|la) de ([\p{L}]+)(?:,? es[ea] no)?/giu, (m, z) => (setZonas.has(normalizar(z)) ? ' ' : m)).replace(/\blas de lona\b/gi, 'zapatillas')
      .replace(/\b(?:la )?(?:app|aplicaci[oó]n) (?:del|en el) (?:celular|celu|tel[eé]fono)\b/gi, 'aplicación');
    limpio = limpio.replace(/\b(?:un |el )?(?:fin de semana|finde) largo\b/gi, ' ').replace(/\b(?:la )?tecnolog[ií]a no es lo m[ií]o\b/gi, ' ')
      .replace(/\b(?:me parece|creo) (?:q|que) (?:dijiste|era|dec[ií]a)(?: el)? (?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b(?: pero no (?:estoy segur[oa]|me acuerdo))?/gi, ' ')
      .replace(/\b(?:vale|sirve|incluye|cubre|entra)(?: para| con)? (?:el )?desayuno\b(?: tambi[eé]n)?/gi, 'incluye todo')
      .replace(/\bla provincia (?=(?:tambi[eé]n )?(?:tiene|tendr[aá]|hay)\b)/gi, 'con banco provincia ').replace(/\bo solo es (?:el |la )?(?:banco )?(?:naranja(?: x)?|bbva|macro|galicia|santander|modo|ual[aá]|naci[oó]n|provincia|mercado pago)\b/gi, ' ')
      .replace(/\bo sea\b,?/gi, ' ');
    limpio = limpio.replace(/(^|[,.;] ?|\bno,? )(?:esper[aá]|par[aá]|aguant[aá]|un (?:toque|segundo|momento))(?= ?(?:[,.;]|$))/giu, '$1 ')
      .replace(/\b(?:el|la|los|las) de (?!la |el |los |las )[^,.;?]{2,25}? no(?= ?(?:xd+|ja(?:ja)*|[,.;]|$))(?! ?\?)/gi, ' ')
      .replace(/\b(?:porque |pq |y |que )?(?:a veces )?no (?:puedo|podemos|voy a poder) (?:salir|ir|comprar|pasar)(?: a comprar)? (?:el|los) (?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?)/gi, ' ');
    if (/\bhotel/i.test(limpio)) limpio = limpio.replace(/\b(?:el )?desayuno\b/gi, ' ');
    limpio = limpio.replace(/\btope de cuotas\b/gi, 'cuotas')
      .replace(/\b(?:el |la )?(?:finde|fin de semana|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo) (?:ya )?(?:lo |la )?(?:tengo|estoy) (?:tomad[oa]|ocupad[oa]|complicad[oa])/gi, ' ')
      .replace(/\b(?:o )?(?:cierran?|abren?|est[aá]n? (?:abiert|cerrad)[oa]s?)(?: todo)? (?:por|en|para) (?:la |las )?(?:navidad|fiestas|a[ñn]o nuevo)\b/gi, ' horarios ')
      .replace(/,? ?\b(?:pero |que )?(?:el |la |lo |los |las )?(?:de |del |con )?(?:naranja(?: x)?|bbva|macro|galicia|santander|modo|ual[aá]|naci[oó]n|provincia|mercado pago) no (?:tiene|tienen|ten[ií]a|hay|hab[ií]a) (?:nada|ning[uú]n\w*)(?: \w+)?/gi, ' ');
    if (normalizar(crudo) && !normalizar(limpio)) return fin(simple('Dale, eso no. ¿Qué buscás entonces?'));
    let t = completarZona(corregir(sinJerga(normalizar(limpio))), Boolean(previo?.pidioZona)).replace(/^(?:que onda|pero|sino|mejor|prefiero|no) (?=\w)(?!tengo|uso|mas|gracias|me|es|era|entend|sab|serv|en |hay)/, '');
    if (!t) return fin(simple(/\S/.test(crudo) ? 'No te entendí. Escribime qué querés comprar o a dónde vas.' : 'Contame qué querés comprar o a dónde vas.'));

    // ---- Charla ----
    if (/\b(?:numero|telefono)(?: de| del| para| al){1,2} (?:\w+ ){0,2}?(?:atencion|banco|contacto|cliente)\b|\b0800\b/.test(t)) return fin(simple('No tengo los teléfonos de los bancos. El número está al dorso de tu tarjeta y en la página oficial. No uses uno que encuentres en redes o te manden por mensaje: es una estafa común.', []));
    if (/^(?:muchas )?(?:gracias|genial|buenisimo|perfecto|joya|barbaro|dale gracias|ok|okey|listo|dale)(?: (?:gracias|che|genio|crack))*$/.test(t)) return fin(simple('¡De nada! Antes de pagar, fijate que la promo te aparezca en la app del banco.', []));
    if (/^(?:(?:bueno|ok|dale|listo|perfecto|buenisimo) )*(?:muchas |mil )?gracias\b/.test(t) && !/\?/.test(crudo) && !/\b(?:jubilad\w*|pensionad\w*|como|cuando|cual|que dia|puede|podes|decir|decime|repet\w*|topes?|vence\w*|dura|hasta)\b/.test(t) && !leerTema(t)) return fin(simple('¡De nada! Antes de pagar, fijate que la promo te aparezca en la app del banco.', []));
    if (/^(?:chau|adios|nos vemos|hasta luego)\b|\bchau\b|\bno (?:vuelvo a|voy a) usar(?:te)? (?:esto|mas)\b/.test(t)) return fin(simple('¡Chau! Buenas compras.', []));
    if (/\b(?:clave|contrasena|pin|token|codigo de seguridad)\b/.test(t) && !/\bclaves? (?:publica|del descuento)\b/.test(t)) return fin(simple('No puedo cambiar ni ver tu clave: hacelo solo desde la app oficial de tu banco (“Olvidé mi clave”) o en un cajero. **Si alguien te la pidió** por mensaje, llamada o un link, no se la des: es una estafa. Si ya la diste, llamá al número del dorso de tu tarjeta ahora.', []));
    if (/\bchantas?\b|\bno sirve para nada\b|\bsemana pasada\b.*\bhoy\b.*\bno\b/.test(normalizar(crudo)) && !leerTema(t)) return fin(simple('Te entiendo. Las promos cambian seguido: algunas valen solo ciertos días y otras vencen, y yo muestro solo las que siguen publicadas. Decime el lugar y el banco y te digo si queda alguna.'));
    const saluda = /^(?:hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|hey|ey|eu|epa|holis|que tal)\b/.test(t);
    if (saluda) t = t.replace(/^(?:hola|buenas (?:tardes|noches)|buen(?:os)? dias?|buenas|hey|ey|eu|epa|holis|que tal)\b(?: (?:como (?:estas|va|andas)|che|que tal|que onda))*/, '').trim();
    if (saluda && !t) return fin(simple('¡Hola! Decime qué querés comprar o a dónde vas y te busco la promo. Por ejemplo:'));
    if (/^(?:ayuda|ayudame|que (?:podes|sabes) hacer|como (?:funcionas|te uso|funciona(?: esto)?)|quien sos|sos (?:una? )?(?:ia|robot|bot|humano|persona)).*$/.test(t)) return fin(simple('Busco entre las promos de los bancos y billeteras que lee la app. Preguntame por un lugar (“Farmacity”), un antojo (“pizza”), un día (“el viernes”), un banco (“con Galicia”) o una compra (“voy a gastar 50 mil en el súper”). Si el banco publica los locales adheridos, también te digo cuáles son. Soy un programa: tus preguntas no salen de este dispositivo.'));

    const previas = ctx.ids.length > 0;
    const dicho = normalizar(crudo);
    if (/\bwi ?fi\b/.test(dicho)) return fin(simple('No sé si hay wifi: solo tengo los descuentos que publican los bancos. Eso preguntalo en el lugar.', previas ? ['Ver más'] : SUGERENCIAS));
    if (/\bcomision(?:es)?\b/.test(dicho) && !/\bme (?:cobr\w+|descont\w+)\b|\bqueja\b/.test(dicho)) return fin(simple('De comisiones no sé: solo tengo los descuentos que publican los bancos y billeteras.', previas ? ['Ver más'] : SUGERENCIAS));
    if (/\b(?:sale|figura|aparece|dice|marca)\b.*\b(?:ya (?:la |lo )?use|usada)\b/.test(dicho)) return fin(simple('Eso no lo puedo ver: no tengo acceso a tu cuenta ni a tus compras. Si el banco la marca como usada y no la usaste, reclamá desde su app. Si no te responden, podés ir a Defensa del Consumidor.', previas ? ['¿Qué condiciones tiene?'] : SUGERENCIAS));
    if (/\b(?:tarjeta|cuenta)\b.*\b(?:de|con) (?:mi|la) (?:senora|mujer|espos[oa]|marido|pareja|novi[oa]|mama|papa|viej[oa]|hij[oa]|herman[oa]|abuel[oa]|suegr[oa])\b/.test(dicho) && /\b(?:cuenta|sirve|vale|puedo|se puede|me lo toman)\s*$/.test(dicho)) return fin(simple('Vale el banco de **la tarjeta con la que se paga**, no el tuyo. Si podés usarla vos sin ser el titular, el banco casi nunca lo aclara: confirmalo con el banco antes de pagar.', ['¿Qué condiciones tiene?', '¿Qué tope tiene?']));
    if (/\b(?:es|era) de otro banco\b/.test(dicho) && !leerBancos(t).con.length && !leerTema(t)) return fin(simple('Perdón, me confundí de banco. ¿Con cuál querés pagar? Decime el nombre y busco solo las de ese.', op.bancos.map((b) => `Con ${nombreDe(b)}`).slice(0, 4)));
    if (previas && DUDA.test(t)) t = t.replace(/\b(?:dale |muchas |mil )*gracias(?: por la \w+(?: que (?:me )?\w+)?)?\b/, ' ').replace(/\bcuanto dura(?: (?:eso|esa|esto|la promo))?\b/, 'hasta cuando').replace(/ {2,}/g, ' ').trim();
    // "¿qué tope tiene el de hamburguesa?", cuando ya se habló de otra cosa: es sobre lo que mostré antes.
    if (previas && DUDA.test(t) && !leerBancos(t).con.length && !leerMonto(crudo) && !leerFecha(crudo, op.hoy)) {
      const de = leerTema(t);
      const antes = de && de.nombre !== ctx.tema?.nombre && (ctx.memoria ?? []).find((x) => x.tema.nombre === de.nombre);
      if (antes) { ctx.tema = antes.tema; ctx.ids = antes.ids; ctx.foco = antes.ids[0]; ctx.comparando = false; const x = await sobreLaPromo(t, ctx, op, { con: [], sin: [] }); if (x) return fin(x); }
      const marca = !de && !/\bcuotas\b/.test(t) && (t.match(PRODUCTOS) ?? []).find((x) => !comercios.has(x) && !marcas.has(x));
      if (marca) { const x = await sobreLaPromo(t, ctx, op, { con: [], sin: [] }); if (x) return fin({ ...x, texto: `De ${marca[0].toUpperCase()}${marca.slice(1)} no encontré promos. ${/^\*\*/.test(x.texto) ? 'La que te mostré es ' : ''}${x.texto}` }); }
    }
    const fijo = previas && (vistasDe(ctx).find((p) => p.id === ctx.foco) ?? vistasDe(ctx)[0]);
    if (/\bdias desde\b|\bfin de mes o\b/.test(dicho) && /\bvenc\w*/.test(dicho)) return fin(simple(`Cada promo tiene **una fecha fija** de fin que pone el banco: no se cuenta desde el día de la compra.${fijo && ultimoDia(fijo) ? ` Por ejemplo, ${que(fijo)} en ${fijo.comercio} con ${quienDe(fijo)} vale hasta ${cuandoTxt(ultimoDia(fijo), op.hoy)}.` : ''}`, ['¿Qué tope tiene?']));
    if (previas && /\b(?:web|online|internet)\b.*\bo\b.*\blocal(?:es)?\b|\blocal(?:es)?\b.*\bo\b.*\b(?:web|online|internet)\b/.test(dicho) && /\b(?:cambia|igual|lo mismo|vale|sirve|diferencia)\b/.test(dicho)) return fin(simple(`Puede cambiar: algunas promos valen solo en el local y otras solo online.${fijo ? ` Para **${que(fijo)}** en ${fijo.comercio}, ${fijo.condiciones && !/^Bancos:/.test(fijo.condiciones) ? `el banco dice: “${fijo.condiciones}”` : 'el banco no lo aclara: preguntá antes de pagar'}.`.replace(/\.”\.$/, '.”') : ''}`, ['¿Qué locales?', '¿Hasta cuándo?']));
    const recordado = previas && /\btope\b.*\b(?:era|parece|creo)\b/.test(dicho) && /\bpor (?:compra|mes) o (?:por )?(?:compra|mes)\b/.test(dicho) && leerMonto(crudo);
    const conEse = recordado ? vistasDe(ctx).filter((p) => p.tope?.monto === recordado) : [];
    if (recordado && !conEse.length) { const x = await sobreLaPromo('tope por compra o por mes', ctx, op, { con: [], sin: [] }); if (x) return fin({ ...x, texto: `Ninguna de las que te mostré tiene un tope de ${pesos(recordado)}. ${x.texto}` }); }
    if (conEse.length && conEse[0].id !== fijo?.id) { const fr = conEse[0].tope.frecuencia?.toLowerCase() ?? ''; ctx.foco = conEse[0].id; return fin(simple(`El tope de **${pesos(recordado)}** es el de ${listaY(conEse.map((p) => `${p.comercio} con ${nombreDe(p.entidad)}`))}. ${/mensu/.test(fr) ? 'Es por mes: la suma de todas tus compras del mes' : /compra|operaci|transacc/.test(fr) ? 'Es por compra: vale cada vez que pagás' : fr ? `El banco lo publica como “${fr}”` : 'El banco no aclara si es por compra o por mes'}.`, ['¿Hasta cuándo?', '¿Qué condiciones tiene?'])); }
    if (/\b(?:banco|local|caja|cajer[oa]|ahi)\b.*\bme dij\w+ (?:otra cosa|que no|lo contrario)\b/.test(t) && !leerTema(t)) return fin(simple('Perdón por la confusión. Si el banco te dijo otra cosa, **vale lo que diga el banco**: yo leo lo que publica en su página y puede haber cambiado. Decime qué promo era y te paso el link para compararla.', previas ? ['Pasame el link', '¿Qué condiciones tiene?'] : SUGERENCIAS));
    if (/\b(?:como|donde)\b.*\bvencen?\b/.test(t) && !leerTema(t)) return fin(simple('Cada promo lo dice: las que están por terminar llevan “Vence hoy”, “Vence mañana” o el día, y si la tocás ves la fecha completa. También podés preguntarme “¿hasta cuándo?”.', previas ? ['¿Hasta cuándo?'] : SUGERENCIAS));
    if (/\bboludeando\b|\b(?:respondeme|contestame)\b.*\b(?:pregunt\w+|algo)\b|\bno me (?:respondes|contestas)\b/.test(t) && !leerTema(t)) return fin(simple('Perdón. Yo solo sé de descuentos de bancos y billeteras: de otras cosas no tengo información y prefiero decírtelo antes que inventar.'));
    if (/\b(?:codigo|cupon)\b/.test(t) && /\bno (?:me )?(?:funciona|anda|sirve|toma|deja)\b/.test(t)) return fin(simple('No sé por qué falla ese código: yo no doy códigos ni guardo charlas anteriores. Puede estar vencido o ser solo para algunas cuentas. Fijate en la ayuda de esa app.', []));
    if (/\b(?:cerra|cierra|cerrar|termina) (?:la |el |esta |este )?(?:charla|chat|conversacion)\b/.test(t) && !leerTema(t.replace(/\bcerra\b/g, ' '))) return fin(simple('¡Listo! Para cerrar tocá la ✕ de arriba. Buenas compras.', []));
    // "no sé cómo se llama, tiene un cartel verde"
    if (previas && /\bno se (?:el nombre|como se llama)\b/.test(t) && !leerFecha(crudo, op.hoy)) return fin(simple('Sin el nombre no puedo saber si entra. Fijate en el ticket o en la puerta y escribímelo. O preguntá antes de pagar: “¿toman el descuento de mi banco?”. Si te dicen que no, pagás normal y listo.', ['Ver más', '¿Qué tope tiene?']));
    if (previas && /\bpor (?:tarjeta|cuenta|cliente) o (?:por )?persona\b|\bpor persona o (?:por )?(?:tarjeta|cuenta|cliente)\b/.test(t)) return fin(simple('Eso no figura en lo que publica el banco. Lo habitual es que el límite sea por cliente, sumando sus tarjetas, pero confirmalo en las condiciones.', ['¿Qué condiciones tiene?', '¿Hasta cuándo?']));
    if (/\bme salis con\b|\bestas? (?:rot[oa]|fallando)\b/.test(t) && !leerTema(t)) return fin(simple('Perdón, te entendí mal. ¿Qué descuento buscás? Decime el lugar o lo que querés comprar y con qué banco pagás.'));
    if (/\b(?:duen[oa]|central|oficinas?|empresa)\b/.test(t) && /\b(?:app|aplicacion|esto|esta|pagina)\b/.test(t) && !leerTema(t)) return fin(simple('No tengo datos del dueño. Es una app independiente: no es de ningún banco ni tiene oficinas de atención.'));
    if (/\bque hora es\b(?! mejor)|\bhora (?:es|sera) (?:ahora )?en\b/.test(t)) return fin(simple('La hora no la sé: solo busco descuentos de bancos y billeteras.', previas ? ['Ver más', '¿Y mañana?'] : SUGERENCIAS));
    if (/\bgerentes?\b|\b(?:me )?(?:pueden|podes|podrian|van a) llamar(?:me)?\b/.test(t)) return fin(simple('No tengo contactos de los bancos ni puedo hacer que te llamen. Usá el número del dorso de tu tarjeta o la página oficial.', []));
    if (/\b(?:clima|temperatura|pronostico|llueve|llover|va a hacer (?:frio|calor))\b/.test(t) && (!leerTema(t) || /\b(?:el|del) clima\b|\bva a llover\b|\bllueve\b/.test(t))) return fin(simple('Del clima no sé nada: solo busco descuentos de bancos y billeteras.', previas ? ['Ver más', '¿Y mañana?'] : SUGERENCIAS));
    const vistas = ctx.ids.map((id) => promos.find((p) => p.id === id)).filter(Boolean);
    const enFoco = vistas.find((p) => p.id === ctx.foco) ?? vistas[0];
    if (enFoco && /\bminim[oa]\b/.test(t) && !leerTema(t) && !leerBancos(t).con.length) { const minimo = (p) => p.requisitos?.find((q) => q.tipo === 'minimo'); const m = minimo(enFoco); const otras = [...new Set(vistas.filter((p) => p.id !== enFoco.id && minimo(p)).map((p) => `${p.comercio}, ${minimo(p).texto.toLowerCase()}`))]; return fin(simple(`${m ? `${m.texto} para **${que(enFoco)}** en ${enFoco.comercio}` : `Para **${que(enFoco)}** en ${enFoco.comercio}, el banco no nombra una compra mínima en lo que yo leo. Si comprás poco, confirmalo antes de pagar`}.${otras.length ? ` De las otras que te mostré: ${otras.join('; ')}.` : ''}${/\btope\b|\bdevuelven\b|\breintegran\b|\bhasta cuanto\b/.test(t) ? enFoco.tope?.monto ? ` Te devuelven hasta **${pesos(enFoco.tope.monto)}**.` : ' El tope no lo informa.' : ''}`, ['¿Qué tope tiene?', '¿Qué días?'])); }
    if (/\bcuotas\b/.test(t) && /\b(?:mas barat[oa]|sale menos|conviene)\b/.test(t) && leerBancos(t).con.length > 1 && /\b(?:vs|o|contra)\b/.test(t) && !leerTema(t)) return fin(simple('Si las dos son **sin interés**, al final pagás lo mismo: con más cuotas pagás menos por mes. Sale más barata la que además tenga un descuento en %.', previas ? ['¿Qué tope tiene?', 'Ver más'] : SUGERENCIAS));
    if (previas && /\bhacer algo antes\b|\b(?:activar|activarla|inscribir\w*|anotar(?:me|se))\b|\bcon pasar la tarjeta\b/.test(t) && !leerTema(t)) return fin(simple(`Depende de cada promo${enFoco ? `: para **${que(enFoco)}** en ${enFoco.comercio}, ${enFoco.condiciones ? `el banco dice: “${enFoco.condiciones}”` : 'el banco no aclara si hay que activarla'}` : ''}. Antes de pagar, preguntá en la caja si aplica el descuento.`, ['¿Qué tope tiene?', '¿Qué días?']));
    if (enFoco && /\bdescuento real\b|\bpag(?:o|ando|ar) todo (?:junto|de una|con la tarjeta|en un)\b|\b(?:en )?un(?: solo)? pago\b|\bal contado\b/.test(t) && !/\b(?:despues|devuel\w+)\b/.test(t) && !leerTema(t)) return fin(simple(enFoco.descuentoPct ? `El descuento de **${que(enFoco)}** en ${enFoco.comercio} es del ${enFoco.descuentoPct}%${enFoco.tope?.monto ? `, con tope de ${pesos(enFoco.tope.monto)}` : enFoco.avisoTope === 'sin' ? ', sin tope' : '; el banco no informa el tope'}. Si vale en un solo pago, miralo en las condiciones.` : `**${que(enFoco)}** en ${enFoco.comercio} es solo eso, cuotas: el banco no publica un descuento para esa promo. Si pagás todo junto, no te descuentan nada.`, ['¿Hasta cuándo?', '¿Qué condiciones tiene?']));
    if (previas && /\bmas barat[oa]s?\b/.test(t) && !/\bcuotas\b/.test(t) && !leerTema(t) && !leerBancos(t).con.length) return fin(simple('No veo precios, así que no puedo decirte cuál es más barato. Puedo mostrarte otras opciones, o la que más descuenta.', ['Ver más', '¿Cuál me conviene?']));
    if (enFoco && /\btarjeta fisica\b/.test(t) && leerBancos(t).con.length && !aceptaBanco(enFoco, leerBancos(t).con)) return fin(simple('Depende de cada promo: algunas se pagan con la app y otras con la tarjeta física, y el banco no siempre lo aclara. Mirá las condiciones o preguntá antes de pagar.', ['¿Qué condiciones tiene?', 'Ver más']));
    if (enFoco && /\btarjeta fisica\b|\bsolo con la app\b/.test(t)) return fin(simple(`Para **${que(enFoco)}** en ${enFoco.comercio}, el banco ${enFoco.medios?.length ? `nombra estos medios de pago: ${enFoco.medios.map((m) => m.replace(/-/g, ' ')).join(', ')}. No aclara más que eso` : 'no aclara si se paga con la app o con la tarjeta física'}. Preguntá antes de pagar.`, ['¿Qué condiciones tiene?', '¿Qué días?']));
    if (previas && /\bel \d{2}\b.*\bhasta \d+ ?(?:mil|k|lucas)\b/.test(t)) { const x = await sobreLaPromo('tope', ctx, op, { con: [], sin: [] }); if (x) return fin(x); }
    if (ctx.tema && /\b(?:mas|mayor) tope\b|\btope (?:mas alto|mayor)\b/.test(t) && !leerTema(t)) {
      const e = elegir({ ...ctx, zona: '' }, op); const l = [...e.hoy, ...e.luego].filter((x) => x.p.tope?.monto).sort((x, y) => y.p.tope.monto - x.p.tope.monto).slice(0, POR_TANDA);
      if (!l.length) return fin(simple(`De las promos para ${ctx.tema.nombre} que podés usar, ninguna informa el tope. Mirá las condiciones antes de pagar.`, ['Ver más', '¿Qué condiciones tiene?']));
      ctx.ids = l.map((x) => x.p.id); ctx.vistos = [...ctx.ids]; ctx.foco = null;
      return fin(simple(`La de tope más alto que encontré es ${detalle(l[0].p, op)}`, ['¿Qué días?', '¿Hasta cuándo?'], { promos: l.map(mostrar) }));
    }
    if (/\blimite\b/.test(t) && /\b(?:me queda|disponible)\b/.test(t)) return fin(simple('No puedo ver tu límite ni tu cuenta. Fijate en la app o el home banking de tu banco.', previas ? ['Ver más'] : SUGERENCIAS));
    if (/\b(?:sos|es|trabajas) (?:del?|para) (?:el |un |algun )?(?:banco|galicia|santander|otro)\b/.test(t) && !/\b(?:cuenta|tarjeta|debito|credito|la mia|el mio|es[eao]) (?:\w+ )?es (?:del?|para)\b/.test(t)) return fin(simple('No soy de ningún banco. Soy un programa de esta app, que junta descuentos publicados por varios bancos y billeteras.'));
    if (/\bcuanto (?:me )?cobran?\b/.test(t)) return fin(simple('No sé precios ni cuánto cobra cada uno: solo busco descuentos de bancos y billeteras.', previas ? ['Ver más'] : SUGERENCIAS));
    if (/\b(?:promos?|descuentos?|algo) (?:real(?:es)?|de verdad|posta)\b/.test(t) && !/\b(?:cuanto|cual)\b/.test(t) && !leerTema(t)) return fin(simple('Sí: las promos salen de lo que publica cada banco o billetera, y en la ficha tenés el link para confirmarlo. Decime qué querés comprar y con qué banco pagás.'));
    if (previas && /\b(?:lo|la|se) pierd[eo]\b|\bsi no (?:la|lo) uso\b|\bse acumula\b/.test(t) && !leerTema(t)) { const u = enFoco && ultimoDia(enFoco); const d = leerFecha(crudo, op.hoy); if (u && d && d !== 'mal' && d <= u && estado(enFoco, d).hoy) return fin(simple(`No la perdés: ${cuandoTxt(d, op.hoy)} también vale. El último día es **${cuandoTxt(u, op.hoy)}**.`, ['¿Qué tope tiene?', '¿Qué condiciones tiene?'])); return fin(simple(`Lo normal es que no se guarde: ${u ? `el último día es **${cuandoTxt(u, op.hoy)}** y después ya no vale` : 'cuando la promo termina, ya no vale'}.`, ['¿Qué tope tiene?', 'Ver más'])); }
    if (/\bdebito o (?:con )?credito\b|\bcredito o (?:con )?debito\b/.test(t) && !leerTema(t)) return fin(simple(`Puede cambiar: cada promo dice con qué tarjeta vale.${enFoco ? enFoco.medios?.length ? ` Para **${que(enFoco)}** en ${enFoco.comercio}, el banco nombra: ${enFoco.medios.map((m) => m.replace(/-/g, ' ')).join(', ')}.${enFoco.medios.some((m) => /debito/.test(m)) || !enFoco.medios.some((m) => /credito/.test(m)) ? '' : ' El débito no figura.'}` : ` Para **${que(enFoco)}** en ${enFoco.comercio}, el banco no lo aclara.` : ''}`, previas ? ['¿Qué condiciones tiene?', 'Con débito'] : SUGERENCIAS));
    if (vistas.length > 1 && /\b(?:mas|mayor cantidad de) cuotas\b/.test(t) && /\b(?:la|el|cual) (?:que )?(?:de |tiene |tenga |tengan |con )*(?:mas|mayor)\b/.test(t) && !leerTema(t)) {
      const m = vistas.filter((p) => p.cuotas).sort((a, b) => b.cuotas - a.cuotas || (b.descuentoPct ?? 0) - (a.descuentoPct ?? 0))[0];
      if (m) { ctx.foco = m.id; return fin(simple(`De las que te mostré, la de más cuotas es ${detalle(m, op)}${/\btope\b/.test(t) && m.tope?.frecuencia ? ` El tope es ${m.tope.frecuencia.toLowerCase()}.` : ''} No veo precios, así que no sé cuál sale menos.`, ['¿Qué locales?', '¿Hasta cuándo?'])); }
    }
    if (previas && (/\bcual(?:es)?\b.*\bmas cerca de (?:(?!mi\b|aca\b|casa\b)|mi casa (?:en|de) )|\b(?:a )?(?:menos de )?\d+ cuadras\b|\bcual(?:es)?\b.*\bmas cerca(?: cerca)? mio en\b/.test(t) || (ctx.zona && !leerTema(t) && /\b(?:mas cerca|queda mejor|mas cercan[oa]s?) (?:de|a|que)\b|\bsigue existiendo\b/.test(t)))) return fin(!vistas.some((p) => p.locales) ? simple(`No tengo las direcciones${vistas.length > 1 ? ' de esos lugares' : enFoco ? ` de ${enFoco.comercio}` : ''}: el banco no publica una lista que yo pueda leer. Buscá el lugar en el mapa y preguntá ahí si toman la promo.`, ['¿Qué condiciones tiene?', 'Ver más']) : simple('No puedo comparar distancias entre barrios ni saber si un local sigue abierto: solo tengo las direcciones que publica el banco. Con tu ubicación sí te ordeno los locales por cercanía.', [{ texto: 'Usar mi ubicación', accion: 'ubicacion' }, 'Ver más']));
    // Promos solo para jubilados: son pocas y están marcadas.
    if (/\b(?:jubilad|pensionad)/.test(t) && !leerTema(t)) {
      const lista = promos.filter((p) => (p.entidad === 'anses' || p.requisitos?.some((q) => q.tipo === 'jubilados')) && !ctx.nunca.includes(p.entidad)).map((p) => ({ p, dia: proxima(p, op.hoy) })).filter((x) => x.dia)
        .map((x) => ({ ...x, est: estado(x.p, x.dia), ...comoLoTengo(x.p, new Set([...op.bancos, ...ctx.mios]), op.tarjetas) })).sort((a, b) => Number(b.tengo === true) - Number(a.tengo === true) || (b.p.descuentoPct ?? 0) - (a.p.descuentoPct ?? 0)).slice(0, POR_TANDA);
      if (lista.length) { ctx.ids = lista.map((x) => x.p.id); ctx.vistos = [...ctx.ids]; ctx.foco = null; return fin(simple(`${op.bancos.length && !lista.some((x) => op.bancos.includes(x.p.entidad)) ? 'Con tus bancos no encontré ninguna marcada para jubilados. Hay estas con otros medios' : 'Estas promos son para jubilados o pensionados'}. Puede haber más: no todos los bancos lo aclaran.`, ['¿Qué tope tiene?', '¿Hasta cuándo?', '¿Qué condiciones tiene?'], { promos: lista.map(mostrar) })); }
    }
    if (enFoco && /\bqr\b/.test(t) && !leerTema(t)) return fin(simple(enFoco.medios?.length ? `Para **${que(enFoco)}** en ${enFoco.comercio}, el banco nombra estos medios de pago: ${enFoco.medios.map((m) => m.replace(/-/g, ' ')).join(', ')}.${enFoco.medios.some((m) => /qr/.test(m)) ? '' : ' QR no figura: preguntá en el local antes de pagar.'}` : `El banco no aclara si **${que(enFoco)}** en ${enFoco.comercio} vale pagando con QR. Preguntá en el local antes de pagar.`, ['¿Qué días?', '¿Qué condiciones tiene?']));
    if (previas && /\b(?:pedidos ?ya|rappi|delivery|app del local)\b/.test(t) && (!leerBancos(t).con.length || /\bcombinar\b/.test(t)) && !leerMonto(crudo) && /\b(?:sirve|vale|aplica|funciona|anda|cuenta)\b.*\b(?:igual|solo (?:por|en|x))\b|\bsigue (?:valiendo|sirviendo)\b|\bapp del local\b|\bcombinar\b|\b(?:uso|pido)\b.*\b(?:rappi|pedidos ?ya) (?:me )?(?:cuenta|vale|sirve)$/.test(t) && !/rappi|pedidos ?ya/i.test(enFoco?.comercio ?? '')) return fin(simple('El banco casi nunca lo aclara. Lo normal es que la promo de un local valga pagando ahí o en su propia app, y no en PedidosYa o Rappi, que tienen promos aparte. Confirmalo antes de pedir.', ['¿Qué condiciones tiene?', 'PedidosYa', 'Rappi']));
    if (vistas.length && /\bcuantas cuotas\b/.test(t) && !leerTema(t) && (!leerBancos(t).con.length || vistas.every((p) => aceptaBanco(p, leerBancos(t).con)))) {
      const por = new Map(); for (const p of vistas) if (p.cuotas) por.set(p.cuotas, [...new Set([...(por.get(p.cuotas) ?? []), p.comercio])]);
      if (por.size) return fin(simple(`De las que te mostré: ${[...por].sort((a, b) => b[0] - a[0]).map(([n, l]) => `**${n} cuotas** en ${l.join(', ')}`).join('; ')}. ${vistas.some((p) => p.cuotas && p.tope?.monto) ? 'Alguna tiene tope: mirá las condiciones.' : 'Ninguna informa un tope.'}`, ['¿Qué condiciones tiene?', '¿Hasta cuándo?']));
    }
    if (/\bcuotas?\b/.test(t) && /\bcomo (?:funcionan?|se calculan?|es)\b/.test(t) && !leerTema(t)) return fin(simple('Sin interés, se divide el total: una compra de $60.000 en 6 cuotas son **$10.000 por mes**, y no pagás de más. Casi siempre piden **tarjeta de crédito**: con débito se paga todo junto. Decile al cajero cuántas cuotas querés antes de pasar la tarjeta.', previas ? ['¿Qué condiciones tiene?', '¿Qué tope tiene?'] : SUGERENCIAS));
    if (/\b(?:mismo precio|recargo|sube (?:algo|el precio)|mas caro)\b/.test(t) && /\bcuotas?\b/.test(t) && !leerTema(t)) return fin(simple('En cuotas **sin interés** pagás el mismo total, repartido. Lo que sí puede pasar es que el comercio tenga un precio más bajo de contado: preguntá los dos antes de pagar.', previas ? ['¿Qué condiciones tiene?', '¿Hasta cuándo?'] : SUGERENCIAS));
    if (previas && !leerTema(t)) {
      if (/\bmaximo que (?:te |me |le )?(?:descuentan|devuelven|dan|reintegran|hacen)\b/.test(t)) { const x = await sobreLaPromo('tope', ctx, op, { con: [], sin: [] }); if (x) return fin(x); }
      if (/\b(?:volver a decir|repet(?:is|ime|ir)|de nuevo)\b/.test(t) && /\bdias?\b/.test(t)) { const x = await sobreLaPromo('que dias', ctx, op, { con: [], sin: [] }); if (x) return fin(x); }
    }
    if (previas && /\b(?:dijiste|decias|decia)\b/.test(normalizar(crudo)) && /\b(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\b/.test(normalizar(crudo)) && !leerTema(t)) { const x = await sobreLaPromo('que dias', ctx, op, { con: [], sin: [] }); if (x) return fin(x); }
    if (/\b(?:mas cerca|queda cerca|conviene)\b/.test(t)) {
      const ps = t.split(' '); const zs = new Set();
      for (let i = 0; i < ps.length; i++) for (let n = 4; n; n--) { const z = ps.slice(i, i + n).join(' '); if (i + n <= ps.length && setZonas.has(z) && !comercios.has(z.replace(/ /g, ''))) { zs.add(z); i += n - 1; break; } }
      if (zs.size >= 2) return fin(simple('No puedo calcular distancias entre barrios. Decime **un barrio y un lugar**, por ejemplo “McDonald\'s en Palermo”: si el banco publica la lista, te muestro los locales de ahí.', [{ texto: 'Usar mi ubicación', accion: 'ubicacion' }, 'Ver más']));
    }
    if (/\bferiados?\b/.test(t) && !leerFecha(crudo, op.hoy) && !leerTema(t)) return fin(simple('No tengo el calendario de feriados. Decime la fecha, por ejemplo “el 1/1”, y te muestro lo de ese día.', ['¿Y mañana?', '¿Qué hay de bueno hoy?']));
    if (/\bno (?:anda|funciona|carga|me carga|abre|me abre)\b/.test(t) && !leerTema(t)) return fin(simple('¿Es la app o una promo? Si es la app, cerrala y volvé a abrirla. Si una promo no te la tomaron, fijate el día, el tope y si te aparece en la app del banco.', previas ? ['¿Qué condiciones tiene?', '¿Hasta cuándo?'] : SUGERENCIAS));
    if (/^(?:cancelar?|volver|reiniciar|menu|inicio|empezar (?:de nuevo|de cero|otra vez)|empecemos de nuevo|nueva (?:charla|busqueda))$/.test(t)) { Object.assign(ctx, nuevoCtx(), { mios: ctx.mios, nunca: ctx.nunca, sinCredito: ctx.sinCredito }); return fin(simple('Listo, empezamos de nuevo. ¿Qué querés comprar o a dónde vas?')); }
    if (/\bfeli(?:z|ces) (?:navidad|fiestas|ano|reyes)\b/.test(t) && t.split(' ').length <= 5) return fin(simple('¡Felices fiestas! 🐀 ¿Te busco alguna promo?', ['Compra navideña', 'Regalos', 'Salir a comer']));
    if (/\bratas?\b/.test(t) && !leerTema(t)) return fin(simple('¡Gracias! Acá ser rata es un elogio: es quien no regala la plata. ¿Qué querés comprar?'));
    if (/^(?:ja|je|ji){2,}\w*$/.test(t)) return fin(simple('😄 ¿Te busco alguna promo?'));
    if (/^(?:si|sip|claro|obvio|de una)$/.test(t)) return fin(simple(ctx.pidioZona ? 'Decime el barrio o la localidad, o tocá “Usar mi ubicación”.' : 'Dale. Contame qué querés comprar o a dónde vas.', ctx.pidioZona ? [{ texto: 'Usar mi ubicación', accion: 'ubicacion' }] : SUGERENCIAS));
    if (/^(?:no|nop|nah|ninguna|nada|nada mas)(?: gracias)?$/.test(t)) return fin(simple('Listo. Si necesitás otra promo, escribime.', previas ? ['¿Qué hay de bueno hoy?'] : SUGERENCIAS));
    const cuentaMal = /\bcuenta\b.*\bbloquead/.test(t);
    const pideAlgo = cuentaMal || /\b\d{1,2} cuotas\b/.test(t) || /\ben [a-z ]{3,30} no (?:me )?(?:queda|sirve|puedo|voy|vivo)\b/.test(t) || DUDA.test(t) || leerTema(sinJerga(t)) || leerFecha(crudo, op.hoy) || leerBancos(t).con.length;
    if (/\b(?:no eso no|eso no|no me sirve|no me gusta|otra cosa)\b/.test(t) && !pideAlgo && !/\bque dias?\b/.test(t)) return fin(simple(previas ? 'Dale, busquemos otra. ¿Querés ver más opciones, otro día u otro lugar?' : 'Dale. ¿Qué buscás entonces?', previas ? ['Ver más', '¿Y mañana?', 'Empezar de nuevo'] : SUGERENCIAS));
    if (!pideAlgo && /\b(?:inutil|idiota|tont[oa]|estupid[oa]|boludo|pelotudo|forro|no me (?:sirvio|servis|ayudaste|entendes)|no (?:entendes|servis|sabes) nada|que (?:malo|mal|desastre)|cualquiera (?:dijiste|me tiraste)|no era eso|esta mal eso)\b/.test(t)) return fin(simple('Perdón, no le pegué. Probá con pocas palabras: el lugar o lo que querés comprar y, si querés, el día. Por ejemplo:'));
    if (/\btope\b.*\bqued(?:a|o|aba)\b|\bqued(?:a|o|aba)\b.*\btope\b/.test(t) && !leerTema(t)) return fin(simple('No veo tus compras, así que no lo puedo calcular acá. Si las anotás con **“La usé”** en cada promo, en **Guardadas → Mis compras** ves cuánto tope te queda.', previas ? ['¿Qué tope tiene?'] : []));
    if (/\b(?:me cobraron|cobraron (?:doble|de mas|mal)|cobro doble|no me (?:devolvieron|reintegraron|descontaron|hicieron el descuento|llego el reintegro|(?:dieron|aplicaron|tomaron|pasaron|hicieron) (?:el |la |ningun )?(?:descuento|promo|reintegro|beneficio))|reclam\w+|quej\w+|devolucion)\b/.test(t)) return fin(simple(`Eso no lo puedo resolver yo: no veo tus compras.${/\bno me (?:dieron|hicieron|aplicaron|tomaron|devolvieron|reintegraron|descontaron|pasaron)\b/.test(t) ? ' Suele pasar por el día, el medio de pago o porque ya usaste el tope.' : ''} Reclamá desde la app de tu banco o billetera, con el ticket a mano, y si no te responden podés ir a Defensa del Consumidor. Si querés, te busco el tope o las condiciones de la promo.`, previas ? ['¿Qué tope tiene?', '¿Qué condiciones tiene?'] : []));
    if (!pideAlgo && /\b(?:mi culpa|siempre (?:pasa |es )?lo mismo|son todos iguales|una verguenza|estoy (?:hart[oa]|podrid[oa]|cansad[oa]) de)\b/.test(t)) return fin(simple('Entiendo la bronca, y no digo que sea culpa tuya. Yo no puedo ver ni corregir un pago: eso lo resuelve tu banco. Lo que sí puedo es decirte el día, el tope y las condiciones de una promo antes de que pagues.', previas ? ['¿Qué condiciones tiene?', '¿Qué tope tiene?'] : SUGERENCIAS));
    if (/\b(?:(?:hablar|pasame|comunicame|atienda|quiero) con (?:alguien|una persona|un humano|un asesor)|atencion al cliente|(?:cancel\w+|cancelo) (?:el |un |mi )?pedido)\b/.test(t)) return fin(simple('No puedo comunicarte con nadie ni ver tus pedidos: soy un programa que busca descuentos. Entrá a la app o a la página oficial de esa empresa y buscá “Ayuda”.', []));
    if (/\b(?:no (?:veo|leo) bien|la vista|me cuesta (?:leer|ver|escribir)|no entiendo (?:nada|bien|mucho|como|la app|esto|los)|no se (?:ni )?como se usa)\b/.test(t) && !(previas && SOLO_HOY.test(t)) && !leerBancos(t).con.length && !leerTema(t)) return fin(simple('Tranqui, vamos de a poco. Escribime solo **una cosa**: un lugar, como “farmacia”, o tu banco. Yo te digo cuánto te descuentan y qué día.', ['Farmacia', 'Súper', 'Nafta']));
    if (/\b(?:que (?:es|son|significa|quiere decir)|como funciona) (?:\w+ ){0,4}(?:tope|reintegro|csi|cuotas sin interes|porcentajes?)\b|\btope que es\b/.test(t) && !leerTema(t)) return fin(simple('**Descuento o reintegro del 20%**: de cada $1.000 te ahorrás $200; el reintegro lo pagás y después te lo devuelven. **Tope**: lo máximo que te devuelven; si gastás más, el resto lo pagás a precio normal, no te cobran de más. **Cuotas sin interés (CSI)**: pagás en partes, sin recargo.', previas ? ['¿Qué tope tiene?', '¿Hasta cuándo?'] : SUGERENCIAS));
    if (/\b(?:acumul\w+|combinar|juntar|sumar|usar los dos|los dos juntos|dos (?:promos|descuentos))\b/.test(t) && (!leerTema(t) || (previas && /\bcombinar\b/.test(t)))) return fin(simple('Depende de cada promo y no siempre lo publican. Preguntá en la caja antes de pagar, o fijate en las condiciones.', previas ? ['¿Qué condiciones tiene?', '¿Qué tope tiene?'] : SUGERENCIAS));
    if (/\b(?:venta libre|con receta|sin receta|receta medica)\b/.test(t)) return fin(simple('Los bancos no siempre aclaran si vale con receta o con venta libre. Mirá las condiciones de la promo o preguntá en la farmacia antes de pagar.', ['Farmacia', ...(previas ? ['¿Qué condiciones tiene?'] : [])]));
    if (/\b(?:gracias|disculp\w+|perdon por|perdon[ae]\w*|molest\w+)\b/.test(t) && !pideAlgo && !leerMonto(crudo)) return fin(simple('¡De nada, ninguna molestia! Si necesitás otra promo, escribime.', []));
    if (/\b(?:dolar (?:blue|oficial|hoy|mep)|(?:sale|esta|cotiza) (?:hoy )?(?:el )?dolar)\b/.test(t)) return fin(simple(`No sé de cotizaciones${/\b(?:partido|gano|jugo)\b/.test(t) ? ' ni de partidos' : ''}: solo busco descuentos de bancos y billeteras.`));
    if (/\b(?:resultado de|como salio|quien gano|gano o perdio)\b/.test(t) && !leerTema(t)) return fin(simple('No sigo los partidos: solo busco descuentos de bancos y billeteras.'));
    if (/\b(?:sos|hablo con) (?:un |una )?(?:ia|robot|bot|humano|persona|maquina)\b/.test(t)) return fin(simple('Soy un programa, no una persona: busco descuentos de bancos y billeteras. Tus preguntas no salen de este dispositivo.'));
    if (/\bcuenta\b.*\bbloquead|\bbloquead\w+\b.*\bcuenta\b|\bme bloquearon\b/.test(t)) return fin(simple('Qué bronca. Con tu cuenta no puedo ayudarte: no la veo. Llamá al número que figura en la página oficial de tu banco o acercate a una sucursal, y no le pases claves a nadie.', []));
    if (/\b(?:robaron|perdi|clonaron|extravie|bloquear|estafaron|estafa|hackearon)\b/.test(t)) return fin(simple('Yo no puedo hacer nada con tu tarjeta ni con tu cuenta. **Bloqueala ya desde la app de tu banco** o llamá, desde cualquier teléfono, al número que figura en su página oficial. Si te robaron el celular, pedile también a tu compañía que bloquee la línea. No le pases claves ni códigos a nadie.', []));
    if (/\b(?:mis datos|privacidad|que guardas|borra(?:r|me)? (?:todo|mi cuenta|mi perfil|la charla|el chat))\b/.test(t)) return fin(simple('Lo que escribís acá no sale de tu dispositivo. Para empezar de cero, tocá “Nueva charla”. Tus bancos y tu cuenta se borran en **Mi perfil → Cuenta**.', []));
    if (/\b(?:prestamos?|dolar(?:es)?|plazos? fijos?|invertir|inversion(?:es)?|cripto\w*|bitcoin|acciones|cotizacion|saldo|transferencias?|transferir|abrir (?:una )?cuenta|sacar (?:una )?tarjeta|clima|receta de \w+|partido|chiste)\b/.test(t) && !leerTema(t)?.nombre) return fin(simple('De eso no sé: solo busco descuentos de bancos y billeteras. Para temas de tu cuenta, mirá la app de tu banco.'));
    if (/\b(?:instrucciones|prompt|quien te (?:hizo|creo|programo)|chatgpt|gemini|system)\b/.test(t)) return fin(simple('Soy un programa que busca descuentos de bancos y billeteras. Decime qué querés comprar o a dónde vas.'));
    if (/\b(?:vegan[oa]s?|vegetarian[oa]s?|sin tacc|celiac[oa]s?|kosher)\b/.test(t) && !conTexto(normalizar(t.replace(/\b(?:algo|comida|lugares?|para|un|una|restaurante?s?)\b/g, ' '))).length) return fin(simple('Los bancos no publican qué lugares tienen opciones así, y no quiero adivinar. Si me decís un lugar que ya conozcas, te busco la promo.', ['Salir a comer', '¿Qué hay de bueno hoy?']));

    if (/\b(?:barat[oa]s?|economic[oa]s?|precios?|cuanto (?:sale|cuesta|vale))\b/.test(t) && !leerTema(sinJerga(t)) && t.split(' ').length <= 6) return fin(simple('No veo precios, solo descuentos. Si querés, te muestro los de mayor porcentaje.', previas ? ['Más de 30%', 'Ver más'] : ['¿Qué hay de bueno hoy?', 'Salir a comer']));

    // ---- Qué pide ----
    const nota = [
      [/\b(?:pago|pagar|pagando) (?:en|con) efectivo\b/, 'En efectivo no suelen valer: casi todas piden pagar con la tarjeta o la app.'],
      [/\b(?:sobre (?:todo )?el total|lo que supere)\b/, 'Lo normal es que el % se aplique sobre toda la compra, hasta llegar al tope.'],
      [/\b(?:vale|sirve|entra) (?:ahi|en es[ea])\b|\bahi (?:vale|sirve|entra)\b/, 'Si vale en un local puntual no lo puedo confirmar: preguntá ahí antes de pagar.'],
      [/\b(?:pague|cobraron|cobro) (?:dos veces|doble)\b/, 'Por el pago doble no puedo hacer nada yo: reclamalo desde la app de tu banco o billetera.'],
      [/\b(?:rebajas?|liquidacion(?:es)?|ofertas) de (?:enero|febrero|verano|temporada)\b/, 'De rebajas futuras no sé: veo solo lo que los bancos ya publicaron.'],
      [/\b(?:a pie|caminando)\b|\bcerca de (?:alguna|una) plaza\b/, 'No tengo distancias, así que no puedo decirte cuál te queda más cerca ni cuánto se camina.'],
      [/^(?!.*\b(?:rappi|pedidosya)\b).*\b(?:pedido|pido|pedir\w*) (?:por|x) (?:la )?app\b/, 'Casi todas valen pagando en el local. Para pedir por app, buscá directamente “Rappi” o “PedidosYa”.'],
      [/\bprecio de lista\b/, 'Si es sobre el precio de lista o sobre el rebajado, los bancos no lo aclaran: preguntalo antes de pagar.'],
      [/\b(?:uso|usarl[ao]|usar|voy|compro) (?:\d|dos|tres|cuatro) veces\b/, 'Si lo partís en varias compras, el % es el mismo; lo que puede cambiar es el tope.'],
      [/\bcual (?:abre|cierra)\b|\b(?:estacionamiento|horarios?|a que hora|abren|cierran|que papel(?:es)?|algun papel|documento|dni)\b/, 'Horarios, estacionamiento y papeles no los publican los bancos: confirmalo con el lugar.'],
      [/\b(?:cuentan?|entran?|incluyen?|sirven? para|solo (?:para )?)\b.*\b(?:panales?|bebidas?|alcohol|vinos?|remedios|medicamentos|leche|carne|todo)\b|\bbebidas?\b.*\bcuentan?\b/, 'Qué productos entran no siempre lo aclaran: mirá las condiciones o preguntá antes de pagar.'],
      [/\b(?:bajar|bajarla|descargar|instalar|tener)\b.*\b(?:app|aplicacion)\b|\b(?:app|aplicacion)\b.*\b(?:bajar|bajarla|descargar|instalar)\b/, 'Para pagar con MODO o una billetera necesitás la app (MODO también suele estar dentro de la app del banco); si la promo es con tarjeta, alcanza con la tarjeta.'],
      [/\b(?:pagar todo|despues pedir\w*|en el momento|en la caja|lo descuentan en)\b/, 'Si dice “reintegro”, pagás todo y el banco te lo devuelve después; si dice “descuento”, lo normal es que lo hagan en la caja.'],
      [/\bse pisan\b|\btopes? (?:distint|diferente)\w*|\bsuman? los topes\b|\bcada un[oa] tiene (?:el|la) suy[oa]\b|\btope de (?:ambos|los dos|cada)\b/, 'Lo habitual es que cada promo tenga su propio tope, pero no siempre lo aclaran: confirmalo en las condiciones.'],
      [/\b(?:con|para) (?:\d+|mis|unos) (?:amig\w+|personas)\b|\bpor persona\b/, 'Cuántas personas entran no lo aclara la publicación que leo: mirá las condiciones o preguntá antes de pagar.'],
      [/\bno es (?:de |una )?cadena\b/, 'Vale solo en los comercios que nombra cada promo: si el de tu barrio no figura, no entra.'],
      [/\bminimo\b/, 'Si piden una compra mínima, figura en las condiciones de la promo.'],
      [/\bcuotas\b.*\b(?:precio final|cuanto (?:sale|seria|queda))\b|\b(?:precio final|cuanto (?:sale|seria|queda))\b.*\bcuotas\b/, 'No veo precios. Sin interés, cada cuota es el precio dividido por la cantidad de cuotas.'],
      [/\bcual\b.*\bmas barat[oa]\b(?!.*\bcon el descuento\b)/, 'No veo precios. A igual precio, paga menos quien tiene un % de descuento: las cuotas sin interés no bajan el total.'],
      [/\b(?:pagaria|mas barat[oa]|cuanto (?:pago|me sale|sale|cuesta)|cuanto (?:me )?ahorro(?!.*\d)|cuanto (?:\w+ ){0,2}ahorrando(?!.*\d))\b/, 'No veo precios: decime cuánto vas a gastar y te calculo el ahorro.'],
      [/\bes lo mismo o\b.*\botra cosa\b/, 'Son medios de pago distintos: cada uno tiene sus propias promos y sus topes.'],
      [/\b(?:de|a) la (?:vuelta|esquina)\b|\bde mi (?:barrio|calle|cuadra)\b/, 'Si entra ese local puntual no lo puedo saber: preguntá ahí antes de pagar.', 1],
      [/\b(?:decir|mostrar|avisar)(?:les)? (?:algo|nada)\b/, 'Por las dudas, avisá antes de pagar que querés usar el descuento y mostrá la tarjeta. Si es para jubilados, llevá el DNI.'],
      [/\b(?:calle|avenida|av) (?!de\b|mi\b|del\b|la\b|cerca\b)[a-z]{4,}/, 'No puedo buscar por calle: decime el barrio.', 1],
    ].find(([re, , deCrudo], i) => re.test(i === 3 || deCrudo ? normalizar(crudo) : t))?.[1] ?? (() => {
      const m = [...new Set(t.match(PRODUCTOS) ?? [])].filter((x) => !comercios.has(x) && !marcas.has(x));
      return m.length ? `Los bancos publican promos por comercio, no por marca: no sé cuál entra de ${m.map((x) => x[0].toUpperCase() + x.slice(1)).join(' o ')}.` : '';
    })();
    const cadena = /\b(?:hoyts|showcase|cinepolis|cinemark|atlas|glovo)\b/.exec(t)?.[0];
    let sinDatos = cadena && !comercios.has(cadena) && !conTexto(cadena).length ? cadena[0].toUpperCase() + cadena.slice(1) : '';
    const nombraOtro = preguntaPorOtro(t);
    if (previas && SOLO_HOY.test(t) && !nombraOtro && (!leerTema(t) || (/\bera\b/.test(t) && leerTema(t).nombre === ctx.tema?.nombre))) { const r = await sobreLaPromo(t, ctx, op, leerBancos(t)); if (r) return fin(/^En efectivo/.test(nota) ? { ...r, texto: `${nota} ${r.texto}` } : r); }
    if (previas && /\bvence cuando\b|\bcuando vence\b/.test(t) && !leerBancos(t).con.length && !leerTema(t.split(/ (?:porque|pq|tengo|esta semana)\b/)[0])) { const r = await sobreLaPromo(/\btope\b/.test(t) ? 'tope hasta cuando' : 'hasta cuando', ctx, op, { con: [], sin: [] }); if (r) return fin(r); }
    if (nota && !(/^Si lo partís/.test(nota) && leerMonto(limpio)) && !(/^Casi todas valen/.test(nota) && leerFecha(limpio, op.hoy)) && previas && !leerTema(t) && !leerBancos(t).con.length) return fin(simple(nota, ['¿Qué condiciones tiene?', '¿Qué tope tiene?', '¿Hasta cuándo?']));
    const enN = Number(/\b(?:pago|pagar|pagando|hacer\w*|es|son|y) en (\d{1,2})\b(?! (?:mil|lucas|k|pesos|de)\b)/.exec(t)?.[1] ?? 0); // "¿y si pago en 6 con Naranja?"
    const faltanCuotas = (r) => (enN > 1 && r.promos?.length && r.promos.some((p) => p.cuotas) && r.promos.every((p) => (p.cuotas ?? 0) < enN) ? ` En ${enN} cuotas no encontré ninguna de esas.` : '');
    const sumarNota = (r) => ({ ...r, texto: `${r.texto}${faltanCuotas(r)}${nota && !(sinDatos && /no por marca/.test(nota)) ? ` ${nota}` : ''}` });
    if (previas && /^(?:\w+ ){0,3}?(?:cuanto es el |cual es el |el |su )?tope\b(?! (?:de|del|en|con) )/.test(t) && !leerBancos(t).con.length) { const r = await sobreLaPromo(t, ctx, op, { con: [], sin: [] }); if (r) return fin(sumarNota(r)); }
    if (ctx.comparando && previas && /\b(?:tope|maximo|hasta cuando|vence)\b/.test(t) && !leerTema(t)) { const r = await sobreLaPromo(t, ctx, op, leerBancos(t)); if (r) return fin(sumarNota(r)); }
    const sigue = Boolean(ctx.tema || ctx.ids.length);
    const leida = leerFecha(limpio, op.hoy);
    let fecha = leida === 'mal' ? '' : leida;
    if (!fecha && sigue && /\botro dia\b/.test(t)) { // un día distinto del que ya vio y del que no puede
      const no = diaNo ? DIAS_LARGOS.findIndex((d) => normalizar(d).startsWith(normalizar(diaNo).replace(/s$/, ''))) + 1 : 0;
      fecha = sumarDias(ctx.fecha && ctx.fecha >= op.hoy ? ctx.fecha : op.hoy, 1);
      if (diaSemana(fecha) === no) fecha = sumarDias(fecha, 1);
    }
    if (!fecha && !leida) { // "en febrero": lo que sigue vigente ese mes
      const mes = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'].indexOf(/\ben (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/.exec(t)?.[1]);
      const [a, m] = op.hoy.split('-').map(Number); const faltan = (mes + 13 - m) % 12;
      if (mes >= 0 && faltan > 0 && faltan <= 4) fecha = `${a + (mes + 1 < m ? 1 : 0)}-${String(mes + 1).padStart(2, '0')}-01`;
    }
    const monto = leerMonto(limpio);
    const bancos = leerBancos(t);
    const pideLocales = !/\bpor app\b/.test(t) && /\b(?:locales|local|sucursal(?:es)?|direccion(?:es)?|adherid[oa]s?|donde (?:queda|quedan|puedo|esta|estan|hay|es|vale|sirve)|mas cerca(?:no|na|nos)?|cerca (?:mio|mia|de mi|de aca|de casa)|cerca|ubicacion|en que lugar(?:es)?)\b/.test(t) || /^(?:y )?(?:a )?donde$/.test(t);
    const pideCerca = /\bcerca (?:mio|mia|de mi|de aca|de casa)\b|\bmi ubicacion\b|\bmas cerca\b|\bcerca$/.test(t);
    const descarta = previas && /\bningun[oa] de (?:las|los) (?:dos|tres|cuatro|anteriores)\b|\bningun[oa] de es[ao]s\b|\b(?:mejor|dame|pasame|decime|quiero|mostrame) otr[ao]$|\bya fui\b|\bno me (?:digas|des|pases) (?:el|la) (?:que|mism[oa])\b|\b(?:algun[oa] )?distint[oa]$|\botra opcion\b/.test(t);
    const pideMas = descarta || /^(?:dale |mostrame |dame |ver |hay |tenes |y |algun[ao]? |que |no )*(?:mas|otr[ao]s?|siguientes?)(?: (?:promos?|opciones|ofertas?|alternativas?|resultados))?$/.test(t);
    // "más de 30%", "12 cuotas", "sin tope", "con débito": filtros sobre lo que se busca.
    const minCuotas = Number(/\bcuotas\b/.test(t) && (/\b(\d{1,2}) cuotas\b/.exec(t.replace(/\bno (?:\w+ ){0,5}\d+ cuotas\b/g, ' '))?.[1] ?? /\b(?:solo(?: en)?|(?:quiero|busco|necesito) en) (\d{1,2})\b/.exec(t)?.[1]) || 0);
    const sinNo = limpio.toLowerCase().replace(/\bno (?:el|la|los|las|de|del)\b[^,.;]*(?=[,.;])/g, ' ');
    const minPct = /\bgratis\b/.test(t) ? 100 : /\bmitad de precio\b/.test(t) ? 50 : Number(/(\d{1,3})\s*(?:%|por ?ciento)/.exec(sinNo)?.[1] ?? PORCENTAJE_DICHO.exec(normalizar(sinNo))?.[1] ?? /\b([1-9]\d) o mas\b(?! (?:cuotas|mil|lucas|k|pesos))/.exec(normalizar(sinNo))?.[1] ?? 0);
    const sinTope = /\bsin (?:limite|tope)\b|\bque no tengan? tope\b/.test(t) && !/\b(?:tope|limite|maximo)\b.*\bo (?:es |son |va |viene )?sin (?:tope|limite)\b|\bsin (?:tope|limite) o\b/.test(t);
    const debito = /\b(?:no tengo|sin|no uso) (?:la )?(?:tarjeta de |tarjeta )?credito\b|\b(?:solo|con|tengo|es) (?:tarjeta de |tarjeta )?debito\b|^debito$|\bsin tarjeta\b/.test(t);
    // "no tengo crédito" vale para toda la charla, como "no tengo Galicia".
    if (/\bno (?:tengo|uso) (?:la |una? |ninguna )?(?:tarjetas? (?:de )?)?credito\b/.test(t)) ctx.sinCredito = true;
    else if (/\btengo (?:la |una? )?(?:tarjetas? (?:de )?)?credito\b/.test(t)) ctx.sinCredito = false;
    if (/^(?:(?:si|ahora|ya|perdon) )*tengo (?:la |una? )?(?:tarjetas? (?:de )?)?credito$/.test(t)) { ctx.debito = false; return fin(simple('Listo, cuento también las que piden tarjeta de crédito. ¿Qué querés comprar?')); }
    const dosPorUno = /\b2 ?x ?1\b/.test(t);
    const filtra = Boolean(dosPorUno || minCuotas || (minPct && minPct <= 100) || sinTope || debito);
    const soloCuotas = /\bcuotas\b/.test(t) && !/\b(?:sin|no quiero) cuotas\b|\bcuotas o (?:descuento|contado|un pago)\b|\b(?:descuento|contado|un pago) o (?:en )?cuotas\b/.test(t);
    let sinFechas = bancos.resto.replace(/\ba pie\b|\bcaminando\b|\b(?:el )?pedido (?:por|x) (?:la )?app\b/g, ' ').replace(/\b(?:la |el )?(?:calle|avenida|av|linea) (?:de (?:la |el )?)?\w+/g, ' ').replace(/\b\d+ ?(?:k|lucas?|mil|x ?\d)\b|\bpor ?ciento\b|\b(?:limite|mitad de precio|semana que viene|proxima semana|otra semana|nochebuena|fin de ano|ano nuevo|noche vieja|dia de reyes|para reyes)\b/g, ' ').replace(/\b(?:el|dia) \d{1,2}\b(?: de \w+)?|\b\d+\b/g, ' ').replace(/\bcerca(?: (?:mio|mia|de mi|de aca|de casa))?\b(?! de \w)|\bmi ubicacion\b/g, ' ').replace(/ {2,}/g, ' ').trim();
    // "¿qué hay de bueno hoy?", "¿qué promos hay con Ualá?": empieza de nuevo, sin el tema anterior.
    const general = /\b(?:que hay (?:de bueno|hoy|manana|para hoy|para manana)|que (?:promos?|descuentos?|ofertas?) (?:hay|tengo|tenes)|que me recomendas|(?:las )?mejores (?:promos?|descuentos?|ofertas?)|promos? (?:de hoy|del dia|para hoy|con)|recomendame algo)\b|^(?:ver )?(?:promos?|descuentos?|promociones|bancos?)$/.test(t);
    const enDia = /\b(?:en|super|supermercado|supermercados|tienda) dia\b(?! \d)|^dia\b(?! (?:de|del|\d))|^(?:\w+ )?y en el dia\b(?! \d)/.test(t); // el supermercado Día
    const fuera = /\b(?:pero )?(?:que no sea|no|menos|excepto|salvo) (?:en|por) ([a-z ]{3,30})$/.exec(sinFechas);
    for (const [, z] of sinFechas.matchAll(/(?=\ben ([a-z ]{3,25}?) no\b)/g)) {
      if (!setZonas.has(z)) continue;
      const sinZ = sinFechas.replace(new RegExp(`\\ben ${z}\\b(?: no\\b)?`, 'g'), ' ').replace(/ {2,}/g, ' ').trim();
      if ([...sinZ.matchAll(/\ben ([a-z ]{3,25})$/g)].some((m) => setZonas.has(m[1]))) sinFechas = sinZ;
    }
    const lejos = /.*\ben ([a-z ]{3,30}?) no (?:me )?(?:queda|sirve|puedo|voy|vivo)\b/.exec(sinFechas)?.[1];
    if (lejos && setZonas.has(lejos) && sigue) { ctx.zona = ''; ctx.pidioZona = true; return fin(simple(`Listo, ${setZonas.get(lejos)} no. ¿En qué barrio o localidad te queda bien?`, [{ texto: 'Usar mi ubicación', accion: 'ubicacion' }])); }
    if (fuera && setZonas.has(fuera[1])) sinFechas = sinFechas.slice(0, fuera.index).trim();
    if (fuera && setZonas.has(fuera[1]) && sigue && !leerTema(sinFechas)) { ctx.zona = ''; ctx.pidioZona = true; return fin(simple(`Listo, ${setZonas.get(fuera[1])} no. ¿En qué barrio o localidad te queda bien?`, [{ texto: 'Usar mi ubicación', accion: 'ubicacion' }])); }
    // "30 mil en el súper y 8 mil en la farmacia": cada compra con su monto.
    const compras = partirCompras(limpio).map((x) => { const b = leerBancos(normalizar(x.texto)); const r = b.resto.replace(/\b\d+(?: \d{3})*(?: (?:mil|lucas?|k|pesos|palos?))?\b/g, ' ').replace(/ {2,}/g, ' ').trim(); const tm = /\b(?:en|super|supermercado) (?:el )?dia$/.test(r) ? temaComercio('dia', 'Día') : leerTema(r); return tm && { ...tm, monto: x.monto, ...(b.con.length ? { con: b.con } : {}) }; });
    if (compras.length >= 2 && compras.every(Boolean) && new Set(compras.map((x) => x.nombre)).size === compras.length) return fin(sumarNota(comparar(compras, ctx, op, { fecha, bancos: compras.some((x) => x.con) ? { con: [], sin: bancos.sin } : bancos, monto: null, sigue: /^y\b/.test(t) })));
    const porDia = limpio.split(/ y /i).map((x) => { const d = leerFecha(x, op.hoy); const b = leerBancos(sinJerga(normalizar(x))); const tm = d && d !== 'mal' && leerTema(b.resto); return tm && { ...tm, fecha: d, ...(b.con.length ? { con: b.con } : {}) }; });
    if (porDia.length === 2 && porDia.every(Boolean) && porDia[0].nombre !== porDia[1].nombre && porDia[0].fecha !== porDia[1].fecha) return fin(sumarNota(comparar(porDia, ctx, op, { fecha: '', bancos: { con: [], sin: bancos.sin }, monto, sigue: false })));
    const porBanco = t.replace(/\b(?:entonces|si|uso|usar|pago|pagar|con)\b/g, ' ').replace(/\b(?:se )?suman? los topes\b.*/, ' ').replace(/ {2,}/g, ' ').trim().split(/ y (?:en )?/).map((x) => { const b = leerBancos(`con ${x.trim()}`); const tm = b.con.length === 1 && leerTema(b.resto.trim()); return tm && { ...tm, con: b.con }; });
    if (porBanco.length === 2 && porBanco.every(Boolean) && porBanco[0].nombre !== porBanco[1].nombre && porBanco[0].con[0] !== porBanco[1].con[0]) return fin(sumarNota(comparar(porBanco, ctx, op, { fecha, bancos: { con: [], sin: bancos.sin }, monto, sigue: false })));
    if (/\b(?:farmacias?|remedios?|medicamentos?)\b/.test(t) && /\bsuper(?:mercados?)?\b/.test(t) && t.split(' ').length >= 9) {
      if (/\b(?:tambien|vale|sirve|solo) (?:\w+ )?para\b/.test(t)) sinFechas = 'farmacia';
      else if (!fecha && !leerTema(t)?.n) return fin(sumarNota(comparar([temaAntojo(antojoDe('farmacia')), temaAntojo(antojoDe('supermercado'))], ctx, op, { fecha, bancos, monto, sigue: false })));
    }
    if (/\bverdulerias\b/.test(t) && /\bcarnicerias?\b/.test(t) && t.split(' ').length >= 9) { const c = comparar([temaAntojo(antojoDe('verdulerias')), temaAntojo(antojoDe('carniceria'))], ctx, op, { fecha, bancos, monto, sigue: false }); return fin(sumarNota({ ...c, texto: c.texto.replace(/ Te conviene \*\*[^*]+\*\*\./, '') })); }
    // "¿mac o burger king?": se comparan.
    let dicha = null;
    for (const m of sinFechas.matchAll(/\b(?:en|por|zona de|barrio de|barrio|desde|cerca de|(?:voy|vamos|salgo) (?:\w+ )?(?:a|para)) (?=[a-z])/g)) {
      const resto = sinFechas.slice(m.index + m[0].length).split(' ');
      for (let n = Math.min(4, resto.length); n && !dicha; n--) { const z = resto.slice(0, n).join(' '); if (setZonas.has(z) && !(/^en /.test(m[0]) && comercios.get(z.replace(/ /g, ''))?.bancos.size >= 3)) dicha = { z: setZonas.get(z), resto: '' , corte: [m.index, m.index + m[0].length + z.length] }; }
      if (dicha) break;
    }
    if (dicha) sinFechas = `${sinFechas.slice(0, dicha.corte[0])}${sinFechas.slice(dicha.corte[1])}`.replace(/ {2,}/g, ' ').trim();
    const sacado = ctx.comparo && ctx.comparando ? ctx.comparo.filter((x) => new RegExp(`\\b(?:sin|menos|no quiero) (?:el |la |los |las )?${normalizar(x.nombre)}\\b`).test(t)) : [];
    if (sacado.length && sacado.length < ctx.comparo.length) { const quedan = ctx.comparo.filter((x) => !sacado.includes(x)); ctx.comparo = null; if (quedan.length === 1) sinFechas = `y ${normalizar(quedan[0].nombre)}`; }
    const partes = sinFechas.split(/ (?:o|y|vs|versus|contra) /).filter((x) => x.split(' ').some((w) => w && (!VACIAS.has(w) || w === 'dia')));
    const losDos = !descarta && /\b(?:las|los) dos\b|\bambos?\b|\bambas\b/.test(t) && !leerTema(sinFechas);
    if (losDos && ctx.comparo) return fin(sumarNota(comparar(ctx.comparo, ctx, op, { fecha, bancos, monto, sigue: true, minCuotas })));
    if (losDos && sigue && !bancos.con.length) { ctx.con = []; ctx.sin = []; }
    if (!partes[1] && ctx.comparo && ctx.comparando && !leerTema(sinFechas) && (fecha || bancos.con.length || bancos.sin.length || monto) && !filtra && !pideLocales) return fin(sumarNota(comparar(ctx.comparo, ctx, op, { fecha, bancos, monto, sigue: true })));
    // "zapatillas, puma o topper", "un celu, xiaomi vs motorola": lo que se compara son las marcas.
    if (partes.length === 2) {
      const g = /\b(zapatillas|zapas|ropa|celular(?:es)?|celu|tele(?:visor)?|smart tv|heladera|lavarropas|notebook)s? (?:de )?([a-z]{3,})$/.exec(partes[0].trim());
      if (g && !VACIAS.has(g[2]) && esMarca(leerTema(partes[1].trim()))) {
        const otra = /^puma$/.test(g[2]) ? null : leerTema(g[2]);
        if (esMarca(otra)) partes[0] = g[2]; else if (!otra) { sinDatos = g[2]; partes.splice(0, 1); sinFechas = partes[0]; }
      }
    }
    if (partes.length >= 2 && partes.length <= 4 && !/ (?:o|y) /.test(comercioEn(sinFechas.split(' '))?.n ?? '')) {
      const temas = partes.map((x) => (/^(?:el |super |supermercado )?dia$|\bsuper dia$/.test(x.trim()) ? temaComercio('dia', 'Día') : null) ?? leerTema(x.trim()) ?? parecido(x.split(' ').filter((w) => !VACIAS.has(w)))).filter(Boolean);
      if (temas.length === partes.length && new Set(temas.map((x) => x.nombre)).size === temas.length) { const c = comparar(temas, ctx, op, { fecha, bancos, monto, sigue: /^y\b/.test(t) }); if (dicha) c.texto += ` No miré si hay locales en ${dicha.z}: preguntame de a uno, por ejemplo “${temas[temas.length - 1].nombre} en ${dicha.z}”.`; return fin(sumarNota({ ...c, texto: `${c.texto}${sinDatos ? ` De “${sinDatos}” no encontré promos.` : ''}` })); }
      if (sinDatos && temas.length === partes.length - 1) sinFechas = partes.filter((x) => !x.includes(sinDatos)).join(' ');
    }
    if (partes.length === 2) {
      const w = partes[1].split(' ')[0];
      if (w.length >= 4 && !VACIAS.has(w) && !/^(?:algo|parecido|similar)/.test(w) && esMarca(leerTema(partes[0])) && !leerTema(partes[1]) && !setZonas.has(w) && !conTexto(w).length) sinDatos = w;
    }
    ctx.comparando = false;
    const respuestaZona = dicha || monto || filtra ? null : ctx.pidioZona || sigue ? leerZona(sinFechas.replace(/^(?:y )?(?:(?:estoy|vivo|ando|soy) )?(?:en|por|de|cerca de) /, ''), false) : null;
    const soloZona = respuestaZona && !respuestaZona.resto.trim();
    let tema = soloZona ? null : enDia ? { ...temaComercio('dia', 'Día'), usado: 'dia' } : leerTema(sinFechas);
    if (sigue && ctx.tema && /^la compra navide/.test(tema?.nombre ?? '') && /^(?:y )?(?:pero )?(?:de|para) (?:la )?(?:navidad|las fiestas)$/.test(t)) tema = { ...ctx.tema };
    // La zona se busca en lo que no es el comercio.
    let zona = dicha ?? (soloZona ? respuestaZona : leerZona(tema?.usado ? sinFechas.replace(tema.usado, ' ').replace(/ {2,}/g, ' ').trim() : sinFechas, Boolean(tema || ctx.tema)));
    if (descarta && (!tema || tema.nombre === ctx.tema?.nombre)) { tema = null; ctx.vistos = /\bningun[oa] de (?:las|los|esas|esos)\b/.test(t) ? ctx.ids.slice(0, /\bdos\b/.test(t) ? 2 : /\btres\b/.test(t) ? 3 : undefined) : [ctx.foco ?? ctx.ids[0]]; }
    if (pideCerca && op.ubicacion && !zona) ctx.zona = ''; // "cerca mío" gana sobre el barrio que nombró antes
    let zonaRara = '';
    if (!tema && !zona && !pideMas && !enDia) {
      const sueltas = sinFechas.split(' ').filter((w) => w.length > 1 && !VACIAS.has(w));
      if (sueltas.length) {
        tema = parecido(sueltas);
        // Preguntas sobre lo ya mostrado: se contestan antes de salir a buscar palabras sueltas.
        if (!tema && !sinTope && !debito) { const r = await sobreLaPromo(t, ctx, op, bancos); if (r) return fin(r); }
        const q = sueltas.slice(0, 4).join(' ');
        if (!tema && sigue && sueltas.length <= 3 && (pideLocales || ctx.pidioZona)) { const z = sueltas.find((w) => setZonas.has(w)); if (z) zona = { z: setZonas.get(z), resto: '' }; else if (!(ctx.pidioZona || t.split(' ').length <= 3 || new RegExp(`\\b(?:en|por|de|desde|zona|barrio|a) (?:el |la |los |las )?${sueltas[0]}\\b`).test(t))) { /* no parece un lugar: se usa lo que sí se entendió */ } else if (t.split(' ').length <= 5 || pideLocales) zonaRara = q.slice(0, 40); else sinDatos = q.slice(0, 40); }
        else if (!tema && sigue && sueltas.some((w) => setZonas.has(w))) zona = { z: setZonas.get(sueltas.find((w) => setZonas.has(w))), resto: '' };
        else if (!tema) {
          // Solo si coincide todo lo que escribió: con palabras sueltas de cualquier pregunta saldría cualquier cosa.
          const hallada = q.length >= 3 && !(sueltas.length === 1 && t.split(' ').length > 5) && conTexto(q).length ? q : null;
          const larga = t.split(' ').length >= 6 && !(nombraOtro && sueltas.length <= 2);
          if (!hallada && sigue && larga && (fecha || monto || filtra || bancos.con.length || bancos.sin.length)) { /* se usa lo que sí se entendió */ }
          else if (!hallada && !sigue && larga && (bancos.con.length || filtra)) { /* ídem: "con mi tarjeta de Ualá qué puedo…" */ }
          else if (!hallada && larga) return fin(simple(`${/\b(?:gracias|disculp\w+|perdon)\b/.test(t) ? 'No hay problema. ' : ''}No te entendí del todo. Decímelo en pocas palabras: qué querés comprar, dónde o con qué banco.`));
          else if (!hallada) return fin(simple(`No encontré promos de “${sueltas.slice(0, 6).join(' ').slice(0, 60)}”. Yo solo sé de descuentos: probá con el nombre del lugar o con lo que querés comprar.`, SUGERENCIAS));
          if (hallada) tema = { tipo: 'texto', q: hallada, nombre: `“${hallada}”` };
        }
      }
    }
    // "Simmons en Narnia": un lugar que no conocemos se avisa, en vez de ignorarlo.
    if (esMarca(tema) && tema.usado && !zona) {
      const lugar = /\ben (?:el |la )?([a-z ]{4,30})$/.exec(sinFechas.replace(tema.usado, ' ').replace(/ {2,}/g, ' ').trim())?.[1];
      if (lugar && !lugar.split(' ').some((w) => VACIAS.has(w)) && !antojoDe(lugar)) zonaRara = lugar;
    }
    if (tema) delete tema.usado;

    // ---- Sin tema nuevo: ¿es sobre lo que ya mostré? ----
    if (!tema && !fecha && !monto && !pideMas && !pideLocales && !filtra) {
      const r = await sobreLaPromo(t, ctx, op, bancos);
      if (r) return fin(r);
    }

    if (!tema && !fecha && !monto && !zona && !zonaRara && !general && !pideMas && !pideLocales && !soloCuotas && !filtra && !losDos && !leida && !bancos.con.length && !bancos.sin.length && !/\bmis (?:bancos|tarjetas)\b/.test(t)) return fin(simple('No te entendí. Escribime qué querés comprar o a dónde vas.'));

    // ---- Actualizar la charla ----
    const dijoTengo = [...bancos.con, ...bancos.sin].some((id) => FRASES_BANCO.some((f) => f.id === id && new RegExp(`\\b(?:tengo|uso) (?:\\w+ ){0,3}${f.n}\\b`).test(t)));
    if (dijoTengo) { // "tengo Ualá", "no tengo Galicia": vale para toda la charla
      ctx.mios = [...new Set([...ctx.mios, ...bancos.con])]; ctx.nunca = [...new Set([...ctx.nunca, ...bancos.sin])].filter((x) => !bancos.con.includes(x)); ctx.mios = ctx.mios.filter((x) => !bancos.sin.includes(x));
      if (bancos.con.length) ctx.con = [];
      const unSolo = /\bsolo (?:tengo |con |uso )?|\b(?:tengo|uso) solo\b/.test(t) && bancos.con.length === 1;
      bancos.con = bancos.con.length && (unSolo || !sigue) ? bancos.con : []; bancos.sin = [];
    }
    const misBancos = [...op.bancos, ...ctx.mios];
    if (general && !tema) { ctx.tema = null; ctx.fecha = null; ctx.con = []; ctx.sin = []; ctx.monto = null; ctx.soloCuotas = false; sacarFiltros(ctx); ctx.vistos = []; }
    ctx.foco = null; ctx.pidioZona = false;
    const algoNuevo = tema || fecha || monto || bancos.con.length || bancos.sin.length || soloCuotas || filtra;
    if (tema) {
      const engancha = /^y\b/.test(t); // "¿y en Coto?" conserva el día y el banco
      // Volver a nombrar lo mismo ("la farmacia de la esquina") tampoco es un pedido nuevo: sigue con ese banco y ese día.
      const mismo = ctx.tema?.nombre === tema.nombre;
      if (!engancha && !mismo) { ctx.fecha = null; ctx.con = []; ctx.sin = []; ctx.monto = null; }
      if (!engancha) sacarFiltros(ctx);
      ctx.menos = iMenos >= 0 ? iMenos : null;
      ctx.tema = tema; ctx.soloCuotas = soloCuotas; ctx.vistos = [];
    } else if (algoNuevo) ctx.vistos = [];
    if (/\b(?:cualquier|otros?|otras?|todos los|todas las|demas) (?:bancos?|tarjetas?|billeteras?|medios?)\b/.test(t) && !bancos.con.length) ctx.con = [];
    if (fecha) ctx.fecha = fecha;
    if (!ctx.fecha || ctx.fecha < op.hoy) ctx.fecha = op.hoy;
    if (monto) ctx.monto = monto;
    if (bancos.con.length) { ctx.con = bancos.con; ctx.sin = ctx.sin.filter((x) => !bancos.con.includes(x)); }
    if (bancos.sin.length) { ctx.sin = [...new Set([...ctx.sin, ...bancos.sin])]; ctx.con = ctx.con.filter((x) => !bancos.sin.includes(x)); }
    if (soloCuotas) ctx.soloCuotas = true;
    if (minCuotas) ctx.minCuotas = minCuotas;
    if (minPct && minPct <= 100) ctx.minPct = minPct;
    if (sinTope) ctx.sinTope = true;
    if (debito) ctx.debito = true;
    if (dosPorUno) ctx.dosPorUno = true;
    if (zona) ctx.zona = zona.z; else if (pideCerca || zonaRara || fuera) ctx.zona = '';

    // ---- Buscar ----
    let r = elegir(ctx, op);
    // Dijo que es jubilado y nombró su banco: ANSES se menciona solo si tiene algo para eso.
    if (ctx.con.length > 1 && ctx.con.includes('anses') && !r.todas.some((x) => x.p.entidad === 'anses')) ctx.con = ctx.con.filter((b) => b !== 'anses');
    let antes = leida === 'mal' ? 'Esa fecha no la puedo mirar, así que te muestro la de hoy. ' : zonaRara ? `No reconozco “${zonaRara}” como barrio o localidad. ` : '';
    const filtros = decirFiltros(ctx);
    if (!r.todas.length && filtros) {
      const alt = elegir({ ...ctx, soloCuotas: false, minPct: 0, minCuotas: 0, sinTope: false, debito: false, sinCredito: false, dosPorUno: false }, op);
      if (alt.todas.length) { antes += `No encontré promos${enTema(ctx.tema)}${ctx.con.length ? ` con ${listar(ctx.con)}` : ''}${filtros}. Sin ese filtro: `; ctx.soloCuotas = false; sacarFiltros(ctx); r = alt; }
    }
    if (!r.todas.length && (ctx.con.length || ctx.sin.length || ctx.soloCuotas)) {
      const respeta = elegir({ ...ctx, con: [], soloCuotas: false }, op); // sin lo que dijo que no
      const alt = respeta.todas.length ? respeta : elegir({ ...ctx, con: [], sin: [], soloCuotas: false }, op);
      if (alt.todas.length) {
        antes += `No hay promos${enTema(ctx.tema)}${ctx.con.length ? ` con ${listar(ctx.con)}` : ''}${ctx.soloCuotas ? ' en cuotas' : ''}. Sí con otros medios. `;
        ctx.con = []; if (alt !== respeta) ctx.sin = []; ctx.soloCuotas = false; r = alt;
      }
    }
    if (ctx.con.length > 1 && r.todas.length) {
      const sinNada = ctx.con.filter((b) => !r.todas.some((x) => aceptaBanco(x.p, [b])));
      if (sinNada.length && sinNada.length < ctx.con.length) { antes += `Con ${listar(sinNada)} no encontré promos${enTema(ctx.tema)}. `; ctx.con = ctx.con.filter((b) => !sinNada.includes(b)); }
    }
    const cuando = cuandoTxt(ctx.fecha, op.hoy);
    const Cuando = cuando[0].toUpperCase() + cuando.slice(1);
    const donde = `${enTema(ctx.tema)}${ANTOJOS[ctx.menos] ? ` (sin ${ANTOJOS[ctx.menos].nombre})` : ''}`;
    const conBanco = `${ctx.con.length ? ` con ${listar(ctx.con)}` : ''}${ctx.soloCuotas && !ctx.minCuotas ? ' en cuotas' : ''}${decirFiltros(ctx)}`;

    // Lo que se muestra, según lo que haya.
    let grupo; let intro;
    const plataDe = (p) => (ctx.monto && p.descuentoPct ? ` Gastando ${pesos(ctx.monto)}, te ahorrás **${pesos(ahorro(p, ctx.monto))}**${p.tope?.monto && ctx.monto * p.descuentoPct / 100 > p.tope.monto ? ' (llegás al tope)' : p.tope?.monto ? '' : siNoHay(p)}.` : '');
    const mirarLocales = pideLocales || zona || pideCerca;
    if (r.hoy.length) {
      grupo = r.hoy;
      const m = r.hoy[0]; const n = r.hoy.length;
      const total = n === 1 ? '1 promo' : r.unico ? `${n} promos` : `promos en ${n.toLocaleString('es-AR')} lugares`;
      const plata = plataDe(m.p);
      intro = `${Cuando} ${misBancos.length && !ctx.con.length ? 'tenés' : 'hay'} ${total}${donde}${conBanco}. ${n === 1 ? 'Es' : r.unico || n <= POR_TANDA ? 'La que más conviene es' : 'De los lugares más conocidos, la que más conviene es'} **${que(m.p)}**${r.unico ? '' : ` en ${m.p.comercio}`}${ctx.con.length === 1 && m.p.entidad === ctx.con[0] ? entre(soloDe(m.p)) : ` con ${quienDe(m.p)}`}.${plata}`;
      if (r.aprox) intro = `No encontré promos de ${ctx.tema.nombre} en particular, pero sí del mismo rubro. ${intro.replace(donde, '')}`;
    } else if (r.luego.length) {
      grupo = r.luego;
      const m = r.luego[0];
      intro = `${Cuando} no ${misBancos.length && !ctx.con.length ? 'tenés' : 'hay'} promos${donde}${conBanco}. La próxima es **${cuandoTxt(m.dia, op.hoy)}**: ${que(m.p)}${r.unico ? '' : ` en ${m.p.comercio}`} con ${quienDe(m.p)}.${plataDe(m.p)}`;
    } else if (r.ajenas[0]?.falta) {
      grupo = r.ajenas;
      intro = `Con las tarjetas de tu perfil no hay promos${donde}${conBanco}. ${Cuando} hay, pero ${/^Pide/.test(r.ajenas[0].falta) ? minuscula(r.ajenas[0].falta) : `es ${minuscula(r.ajenas[0].falta)}`}: ${que(r.ajenas[0].p)}${r.unico ? '' : ` en ${r.ajenas[0].p.comercio}`} con ${quienDe(r.ajenas[0].p)}.`;
    } else if (r.ajenas.length) {
      grupo = r.ajenas;
      intro = `Con tus bancos no hay promos${donde}${decirFiltros(ctx)}. ${Cuando} hay con otros, por ejemplo ${que(r.ajenas[0].p)} con ${quienDe(r.ajenas[0].p)}:`;
    } else {
      ctx.ids = [];
      return fin(simple(`No encontré promos vigentes${donde}. Probá con otro lugar o con lo que querés comprar.`));
    }

    // ---- Locales adheridos ----
    let locales = null; const enlaces = [];
    const ubicado = ctx.zona || (pideCerca && op.ubicacion);
    // Un antojo en una zona: los comercios que tienen un local adherido ahí.
    if (mirarLocales && !r.unico && ubicado && !pideMas) {
      const cerca = (await Promise.all([...grupo].filter((x) => x.p.locales).slice(0, 15).map(async (x) => ({ x, l: await localesDe(x.p, ctx, op) }))))
        .filter(({ l }) => l?.lista.length && (l.zona || l.lista[0].km <= 10))
        .sort((a, b) => (a.l.lista[0].km ?? 0) - (b.l.lista[0].km ?? 0)).slice(0, POR_TANDA);
      const aca = ctx.zona ? `en ${ctx.zona}` : op.ubicacion?.nombre ? `cerca de ${op.ubicacion.nombre}` : 'cerca tuyo';
      if (cerca.length) {
        grupo = cerca.map(({ x }) => x);
        const m = grupo[0];
        intro = `${m.dia ? cuandoTxt(m.dia, op.hoy).replace(/^./, (c) => c.toUpperCase()) : Cuando} hay ${cerca.length === 1 ? '1 lugar' : `${cerca.length} lugares`}${donde}${conBanco} con local adherido ${aca}:`;
        locales = { banco: [...new Set(cerca.map(({ l }) => l.banco))].join(', '), total: cerca.length, varios: true, aprox: !ctx.zona && Boolean(op.ubicacion?.nombre), lista: cerca.flatMap(({ x, l }) => l.lista.filter((f) => f.km === undefined || f.km <= 10).slice(0, 3).map((f) => ({ ...f, comercio: x.p.comercio }))) };
      } else intro = `${grupo.some((x) => x.p.locales) ? `No encontré locales adheridos publicados ${aca}${donde}` : `No sé qué locales hay ${aca}: para esto no hay una lista publicada que yo pueda leer`}. Sin contar la zona: ${intro[0].toLowerCase()}${intro.slice(1)}`;
    }
    // ¿Quién publica los locales de este comercio? Si ninguna de las de ese día, se mira el resto.
    const nombreTema = ctx.tema?.tipo === 'comercio' ? ctx.tema.n.replace(/ /g, '') : '';
    const exacto = (x) => !nombreTema || compacto(x.p.comercio) === nombreTema;
    let publica = null;
    if (r.unico && !locales) {
      const con = (l) => l.filter((x) => x.p.locales).sort((a, b) => Number(exacto(b)) - Number(exacto(a)))[0];
      publica = con(grupo) ?? (mirarLocales ? con(r.luego) ?? con(r.ajenas) ?? con(r.todas) : null);
      if (publica && !mirarLocales && (!exacto(publica) || (publica.tengo === false && publica.p.entidad !== grupo[0]?.p.entidad))) publica = null;
    }
    if (mirarLocales && publica) {
      if (!publica.dia) publica.dia = proxima(publica.p, ctx.fecha);
      if (grupo[0] !== publica) intro = `Los locales los publica ${nombreDe(publica.p.entidad)}, que tiene ${que(publica.p)}${donde}${publica.dia ? ` (${cuandoTxt(publica.dia, op.hoy)})` : ''}${publica.falta ? `, aunque ${minuscula(publica.falta)}` : publica.tengo === false ? ', aunque no figura entre tus bancos' : ''}.`;
      grupo = [publica, ...grupo.filter((x) => x !== publica && x.p.locales?.a === publica.p.locales.a)];
    }

    const nuevas = pideMas ? grupo.filter((x) => !ctx.vistos.includes(x.p.id)) : grupo;
    if (!nuevas.length) return fin(simple(`Esas son todas${donde}${conBanco}.`, ['¿Y mañana?', '¿Qué hay de bueno hoy?']));
    const tanda = nuevas.slice(0, mirarLocales && r.unico ? 2 : POR_TANDA);
    ctx.vistos = [...(pideMas ? ctx.vistos : []), ...tanda.map((x) => x.p.id)].slice(-200);
    ctx.ids = tanda.map((x) => x.p.id);
    if (pideMas) intro = `${descarta ? 'Otras' : 'Más'} promos${donde}${conBanco}:`;

    if (publica && !pideMas) {
      locales = await localesDe(publica.p, ctx, op);
      if (locales) {
        locales.comercio = r.unico && ctx.tema.tipo === 'antojo' ? ctx.tema.nombre : locales.comercio;
        const de = `${locales.banco} publica **${locales.total.toLocaleString('es-AR')} ${locales.total === 1 ? 'local adherido' : 'locales adheridos'}** de ${locales.comercio}`;
        if (locales.zona) intro += locales.enZona ? ` ${de}; en ${locales.zona} ${locales.enZona === 1 ? 'hay 1' : `hay ${locales.enZona}`}:` : ` ${de}, pero ninguno figura en ${locales.zona}. Probá con otro barrio.`;
        else if (locales.cerca) intro += locales.lista[0].km > 25 ? ` ${de}, pero el más cercano queda ${textoKm(locales.lista[0].km)}:` : ` ${de}. Los más cercanos${op.ubicacion.nombre ? ` a ${op.ubicacion.nombre}` : ''}:`;
        else intro += locales.pedirZona ? ` ${de}. ¿En qué barrio o localidad estás?` : ` ${de}:`;
        ctx.pidioZona = Boolean(locales.pedirZona || (locales.zona && !locales.enZona));
        if (locales.zona && !locales.enZona) locales = null;
      } else if (mirarLocales) intro += ' No pude cargar la lista de locales: probá de nuevo en un rato.';
    } else if (!locales && !pideMas && (mirarLocales ? !ubicado || r.unico : r.unico && digoAdheridos(tanda[0].p))) {
      const p = tanda[0].p;
      if (!r.unico) intro += ' Elegí un lugar y te digo qué locales están adheridos, si el banco lo publica.';
      else {
        intro += ` ${p.entidad === SIN_BANCO ? 'Para esta promo no hay' : `${nombreDe(p.entidad)} no publica`} una lista de locales que yo pueda leer.`;
        if (urlOk(p.url)) { intro += ' Fijate en su página:'; enlaces.push({ texto: `Ver en la página de ${p.entidad === SIN_BANCO ? p.comercio : nombreDe(p.entidad)}`, url: p.url }); }
      }
    }
    const primera = tanda[0].p; const mejor = tanda.map((x) => x.p).filter((p) => p.descuentoPct > (primera.descuentoPct ?? 0) && p.requisitos?.length).sort((a, b) => b.descuentoPct - a.descuentoPct)[0];
    const alta = !mejor && !ctx.monto && !r.unico && !locales && !pideMas && tanda.map((x) => x.p).filter((p) => p.descuentoPct > (primera.descuentoPct ?? 0) && primera.descuentoPct).sort((a, b) => b.descuentoPct - a.descuentoPct)[0];
    const pideMinimo = primera.requisitos?.find((q) => q.tipo === 'minimo');
    if (pideMinimo && !pideMas && !/^Si piden una compra/.test(nota)) intro += ` ${pideMinimo.texto}.`;
    if (/\b(?:vence|vencimiento|hasta cuando|termina)\b/.test(t)) { const u = ultimoDia(primera); intro += u ? ` El último día es **${cuandoTxt(u, op.hoy)}**.` : ' El banco no publica fecha de fin.'; }
    if (/\btope\b|\bmaximo\b/.test(t) && !ctx.sinTope && primera.descuentoPct) intro += primera.tope?.monto ? ` Su tope es **${pesos(primera.tope.monto)}**${/diari|seman|mensu|compra|vigencia/i.test(primera.tope.frecuencia ?? '') ? ` (${primera.tope.frecuencia.toLowerCase()})` : ''}.${/\bpuedo gastar\b/.test(t) ? ' Es lo máximo que te devuelven: podés gastar más, pero ese resto va a precio normal.' : ''}` : ` ${noInforma(primera)}.`;
    if (/\brappi ?pro\b|\bpedidos ?ya plus\b/i.test(primera.comercio) && !pideMas) intro += ` Ojo: es para la suscripción ${primera.comercio}, no para lo que pidas.`;
    if (/\b(?:cuales son los|que) dias\b|\bdia de la semana\b/.test(t) && !locales && !pideMas) intro += ` Vale ${primera.dias?.length && primera.dias.length < 7 ? `los ${primera.dias.map((d) => DIAS_LARGOS[d - 1]).join(', ').replace(/, ([^,]+)$/, ' y $1')}` : 'todos los días'}${ultimoDia(primera) ? `, hasta ${cuandoTxt(ultimoDia(primera), op.hoy)}` : ''}.`;
    const cerrada = !tanda[0].exclusiva && !pideMas && primera.requisitos?.find((q) => RESTRICTIVOS.has(q.tipo));
    if (cerrada && !normalizar(intro).includes(normalizar(cerrada.texto))) intro += ` Ojo, no es para todos: ${minuscula(cerrada.texto)}.`;
    if (tanda[0].aclara) intro += ` ${tanda[0].aclara}.`;
    if (mejor && !r.unico && !locales && !pideMas) intro += ` También hay ${mejor.descuentoPct}% en ${mejor.comercio}, pero pide: ${mejor.requisitos[0].texto.toLowerCase()}.`;
    if (alta) intro += ` También hay ${alta.descuentoPct}% en ${alta.comercio}${alta.tope?.monto ? `, pero con tope de ${pesos(alta.tope.monto)}` : ''}.`;
    if ((ctx.debito || ctx.sinCredito) && !CLUBES.has(primera.entidad) && !primera.medios?.some((m) => SIN_CREDITO.test(m))) intro += ' El banco no aclara si va con débito: confirmalo antes de pagar.';
    if (sinDatos) intro += ` De “${sinDatos}” no encontré promos.`;
    if (!ctx.dijoModo && misBancos.length && !misBancos.includes('modo') && !ctx.con.includes('modo') && tanda.some((x) => x.p.entidad === 'modo' && x.tengo !== false)) { ctx.dijoModo = true; intro += ' Las de MODO las pagás desde la app de tu banco o la de MODO.'; }
    if (nota && !(sinDatos && /no por marca/.test(nota))) { const min = primera.requisitos?.find((q) => q.tipo === 'minimo'); intro += /^Si piden una compra mínima/.test(nota) ? ` ${min ? `${min.texto}.` : 'El banco no nombra una compra mínima en lo que yo leo: confirmalo antes de pagar.'}` : ` ${nota}`; }
    if (!misBancos.length && !ctx.con.length && !previo && !locales && !enlaces.length) intro += ' Si me decís qué bancos tenés, te muestro solo lo que podés usar.';
    if (misBancos.length) antes = antes.replace('Sí con otros medios. ', r.hoy.length || r.luego.length ? (primera.entidad === 'modo' && !misBancos.includes('modo') ? 'Sí con MODO. ' : 'Sí con otro de tus bancos. ') : 'Sí con otros medios. ');
    intro = (antes + intro).replace(/ Sí con otros medios\. Con tus bancos no hay promos.*?\. (?=[A-ZÁÉÍÓÚ])/, misBancos.some((b) => !normalizar(antes).includes(normalizar(nombreDe(b)))) ? ' Con tus otros bancos tampoco. ' : ' ').replace(/Sin ese filtro: ([A-ZÁÉÍÓÚ])/, (_, c) => `Sin ese filtro, ${c.toLowerCase()}`).replace(/: (?=[A-ZÁÉÍÓÚ¿])/g, '. '); // si después sigue otra oración, no va dos puntos

    const chips = [];
    if (locales?.pedirZona || locales?.aprox) chips.push({ texto: 'Usar mi ubicación', accion: 'ubicacion' });
    else if (!mirarLocales && !locales && r.unico && r.todas.some((x) => x.p.locales)) chips.push('¿Qué locales?');
    if (ctx.tema?.tipo === 'antojo' && !mirarLocales) chips.push(...(ANTOJOS[ctx.tema.i]?.chips ?? []));
    if (nuevas.length > tanda.length) chips.push('Ver más');
    if (ctx.fecha === op.hoy) chips.push('¿Y mañana?');
    if (!misBancos.length && !ctx.con.length) chips.push({ texto: 'Elegir mis bancos', accion: 'bancos' });
    else chips.push('¿Hasta cuándo?');
    return fin({ texto: intro, promos: tanda.map(mostrar), locales, enlaces, chips: chips.slice(0, 4) });
  }

  return { responder };
}
