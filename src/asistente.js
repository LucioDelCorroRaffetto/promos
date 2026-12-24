// Asistente de promos: entiende preguntas en castellano ("quiero comer un mac", "¿y mañana?", "¿qué
// locales de Palermo?") y contesta con las promos que ya están en la app. Corre en el dispositivo:
// ni la pregunta, ni los bancos, ni la ubicación salen de ahí.
import { estado, loTengo, presentar, claveVisible } from './consulta.js';
import { ENTIDADES, RUBROS } from './modelo.js';
import { compacto, diaSemana, distancia, normalizar, ultimoDia, DIAS_LARGOS } from './texto.js';

const LARGO_MAX = 300;
const POR_TANDA = 4;

// ---------- Vocabulario ----------
// re: cómo lo dice la gente · com: qué comercios son · rubro: dónde buscar si ninguno coincide
const ANTOJOS = [
  { re: /\b(?:macs?|mc|big mac|ma?c ?donal\w*|cajita feliz|mcflurry|mccombo)\b/, no: /maquillaj|labial|cosmetic|apple|compu|macbook|notebook/, nombre: "McDonald's", com: /^mc ?donald/, rubro: 'gastronomia' },
  { re: /\bburger ?king\b|\bbk\b/, nombre: 'Burger King', com: /^burger ?king/, rubro: 'gastronomia' },
  { re: /\bhamburgues\w*|\bburgers?\b/, nombre: 'hamburguesas', com: /burger|hamburg|^mc ?donald|^mostaza|wendys/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bpizz\w*/, nombre: 'pizza', com: /\bpizz(?:a|e)/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bhelad\w*/, nombre: 'helado', com: /helad|^grido|^freddo|^rapanui|^lucciano|^chungo|^cadore/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bcafe(?:s|cito|teria)?\b|\bmerendar\b|\bmerienda\b|\bdesayun\w*|\bmedialunas?\b/, nombre: 'café', com: /\bcafe|coffee|starbucks|^havanna|^cabrales|bonafide|^tostado/, solo: 'gastronomia', rubro: 'gastronomia' },
  { re: /\bsushi\b/, nombre: 'sushi', com: /sushi|^osaka\b/, rubro: 'gastronomia' },
  { re: /\bempanadas?\b/, nombre: 'empanadas', com: /empanad/, rubro: 'gastronomia' },
  { re: /\basados?\b|\bparrillas?\b|\bcarne\b|\bcarnicerias?\b/, nombre: 'parrilla y carne', com: /parrilla|carnic|frigorific|asador/, rubro: 'gastronomia' },
  { re: /\bdelivery\b|\bpedir comida\b|\bpedidos ?ya\b|\brappi\b/, nombre: 'delivery', com: /pedidos ?ya|rappi/, rubro: 'gastronomia' },
  { re: /\bvinos?\b|\bvinotecas?\b/, nombre: 'vinos', com: /\bvin[oa]|wine|bodega|vinoteca/, rubro: 'gastronomia' },
  { re: /\b(?:comer|comida|comidas|cenar|cena|almorzar|almuerzo|restaurante?s?|resto|restos|bar|bares|hambre|birra|cerveza|tragos|gastronomia)\b/, nombre: 'salir a comer', rubro: 'gastronomia' },
  { re: /\b(?:super|supermercados?|mandados?|mayoristas?|alimentos|changuito)\b|\bcompras? del mes\b/, nombre: 'el súper', rubro: 'supermercados' },
  { re: /\b(?:naftas?|combustible|gasoil|gnc|cargar el auto|llenar el tanque|estacion de servicio)\b/, nombre: 'nafta', rubro: 'combustible' },
  { re: /\bperfumes?\b|\bperfumerias?\b|\bmaquillaje\b|\blabial(?:es)?\b|\bcosmetic\w*/, nombre: 'perfumería y maquillaje', com: /perfum|parfum|^rouge|pigmento|juleriaque|get the look|cosmet|makeup|beauty/, rubro: 'belleza' },
  { re: /\b(?:farmacias?|remedios?|medicamentos?|panales|ibuprofeno|salud)\b/, nombre: 'farmacia', rubro: 'farmacia' },
  { re: /\banteojos\b|\blentes\b|\bopticas?\b/, nombre: 'ópticas', com: /optic|vision/, rubro: 'farmacia' },
  { re: /\bzapatillas?\b|\bzapas\b|\bbotines\b/, nombre: 'zapatillas', com: /dexter|stock center|open sports|^moov|^nike|^adidas|^topper|^vans\b|^puma\b|^reebok|grid\b|sport|solo deportes|^fila\b/, solo: 'indumentaria', rubro: 'indumentaria' },
  { re: /\bzapatos?\b|\bzapaterias?\b|\bcalzados?\b|\bbotas\b|\bsandalias\b/, nombre: 'calzado', com: /calzad|zapat|shoes|^grimoldi|hush puppies|^viamo|^paruolo|^sarkany|^batistella/, rubro: 'indumentaria' },
  { re: /\b(?:ropa|remeras?|camisas?|pantalon(?:es)?|jeans?|vestidos?|camperas?|buzos?|indumentaria|vestirme|mallas?)\b/, nombre: 'ropa', rubro: 'indumentaria' },
  { re: /\b(?:tele|teles|televisor(?:es)?|celular(?:es)?|celu|heladeras?|lavarropas|aires? acondicionados?|electrodomesticos?|electro|notebooks?|compu|computadoras?|macbooks?|ventilador(?:es)?|tecnologia|smart ?tv)\b/, nombre: 'electro y tecnología', com: /fravega|cetrogar|^naldo|musimundo|megatone|^on ?city|^samsung|^motorola|^sony|^bidcom|casa del audio|^castillo|^gadnic|newsan|^hisense|compra ?gamer|electro|^maxiconsumo electro/, rubro: 'hogar' },
  { re: /\bcolchon(?:es)?\b|\bsommiers?\b/, nombre: 'colchones', com: /colchon|sommier|simmons|cardeuse|springwall|cannon/, rubro: 'hogar' },
  { re: /\bpinturas?\b|\bpinturerias?\b/, nombre: 'pinturerías', com: /pintur|colorshop|^prestigio|^rex\b/, rubro: 'hogar' },
  { re: /\b(?:muebles?|deco|decoracion|bazar|hogar|ferreterias?|sabanas)\b/, nombre: 'la casa', rubro: 'hogar' },
  { re: /\b(?:taxis?|uber|cabify|didi|remis)\b/, nombre: 'taxis y autos por app', com: /cabify|\buber|didi|taxi|remis/, rubro: 'transporte' },
  { re: /\b(?:colectivos?|bondis?|subtes?|sube|trenes|tren|transporte)\b/, nombre: 'el transporte', com: /transporte|\bsube\b|colectiv|subte|\btren/, rubro: 'transporte' },
  { re: /\bpeajes?\b/, nombre: 'peajes', com: /peaje|telepase|autopista/, rubro: 'transporte' },
  { re: /\b(?:viajes?|viajar|vuelos?|hotel(?:es)?|vacaciones|pasajes?|volar|turismo|aereos?)\b/, nombre: 'viajes', com: /viaje|turismo|despegar|almundo|aerolin|hotel|assist|plataforma ?10|travel|flybondi|jetsmart|avantrip|^trip|chevallier|andesmar/, solo: 'viajes', rubro: 'viajes' },
  { re: /\bcines?\b|\bpeliculas?\b/, nombre: 'el cine', com: /\bcine|hoyts|cinemark|cinepolis|showcase|multiplex/, rubro: 'entretenimiento' },
  { re: /\bteatros?\b|\brecital(?:es)?\b|\bentradas?\b/, nombre: 'teatro y recitales', com: /teatro|ticket|plateanet|entrada|arena/, rubro: 'entretenimiento' },
  { re: /\bgimnasios?\b|\bgym\b|\bentrenar\b/, nombre: 'gimnasios', com: /megatlon|\bgym|gimnas|sportclub|sport club|fitness|fiter|on fit/, rubro: 'entretenimiento' },
  { re: /\b(?:salir|salidas?|entretenimiento|paseos?|pasear)\b/, nombre: 'salidas', rubro: 'entretenimiento' },
  { re: /\bjuguet\w*|\bnenes?\b|\bnenas?\b/, nombre: 'juguetes', com: /juguet|\btoy|kinderland|didactic|^cebra|mono coco|city kids|creciendo|tateti/, rubro: 'educacion' },
  { re: /\blibros?\b|\blibrerias?\b|\butiles\b/, nombre: 'libros y librería', com: /librer|libro|cuspide|yenny|ateneo/, rubro: 'educacion' },
  { re: /\b(?:mascotas?|perros?|gatos?|veterinarias?|alimento balanceado)\b/, nombre: 'mascotas', rubro: 'mascotas' },
  { re: /\b(?:peluquerias?|peluquero|barberias?|spa|depilacion|belleza|unas)\b/, nombre: 'belleza', rubro: 'belleza' },
  { re: /\bregal(?:os?|ar|arle)\b|\bdia de(?: la| el|l)? (?:madre|padre|nino|amigo)\b|\bcumple(?:anos)?\b/, nombre: 'regalos', rubro: 'shopping' },
  { re: /\bshoppings?\b/, nombre: 'shoppings', com: /shopping|\bmall\b|\bpaseo\b|galerias/, rubro: 'shopping' },
  { re: /\bfacturas? de (?:luz|gas|agua|internet)\b|\bpagar (?:la luz|el gas|servicios)\b|\binternet\b|\bservicios\b|\bstreaming\b/, nombre: 'servicios', com: /edenor|edesur|metrogas|naturgy|\baysa\b|servicio|factura|telecentro|movistar|^claro\b|^personal\b|flow\b/, rubro: 'servicios' },
];

// Bancos con nombres que son también lugares, palabras o supermercados: piden "banco", "con" o "tarjeta" adelante.
const AMBIGUOS = new Set(['provincia', 'ciudad', 'santafe', 'entrerios', 'sanjuan', 'santacruz', 'corrientes', 'columbia', 'chubut', 'bica', 'piano', 'dino', 'carrefour', 'coto', 'patagonia', 'bancodelsol', 'montemar', 'hipotecario']);
const ALIAS = {
  mercadopago: ['mercado pago', 'mercadopago', 'mp', 'meli'], galicia: ['galicia'], bbva: ['bbva', 'frances'], santander: ['santander', 'rio'], nacion: ['nacion', 'bna'], provincia: ['provincia'], macro: ['macro'],
  ciudad: ['ciudad'], naranjax: ['naranja x', 'naranjax', 'naranja', 'nx'], uala: ['uala'], modo: ['modo'], personalpay: ['personal pay', 'personalpay'], amex: ['american express', 'amex'], mastercard: ['mastercard', 'master card', 'master'], visa: ['visa'],
  anses: ['anses', 'jubilado', 'jubilada', 'jubilados', 'auh'], tarjetaba: ['tarjeta ba', 'ciudadania portena'], yoy: ['yoy'], buepp: ['buepp'], bpn: ['bpn'], bse: ['bse'], clublanacion: ['club la nacion'], bancodelsol: ['sol'], bancor: ['bancor'], corrientes: ['corrientes'], chubut: ['chubut'], bica: ['bica'], piano: ['piano'], dino: ['dino'], columbia: ['columbia'], carrefour: ['carrefour'], coto: ['coto'], icbc: ['icbc'], binance: ['binance'],
};
const SIEMPRE = { provincia: ['cuenta dni', 'bapro'] };
const SIN_BANCO = 'todos';
const nombreDe = (id) => (id === SIN_BANCO ? 'cualquier medio de pago' : null) ?? ENTIDADES.find((e) => e.id === id)?.nombre ?? id;
const FRASES_BANCO = ENTIDADES.filter((e) => e.id !== SIN_BANCO).flatMap((e) => {
  const nombres = ALIAS[e.id] ?? [normalizar(e.nombre).replace(/^banco (?:de |del )?/, '')];
  return [...nombres.map((n) => ({ id: e.id, n, ambiguo: AMBIGUOS.has(e.id) })), ...(SIEMPRE[e.id] ?? []).map((n) => ({ id: e.id, n, ambiguo: false }))];
}).sort((a, b) => b.n.length - a.n.length)
  .map((f) => ({ ...f, re: new RegExp(`(?:^| )((?:(?:con|sin|tengo|y|o|e) )?(?:(?:el|la|mi|una?) )?${f.ambiguo ? '(?:banco (?:de |del )?|tarjeta (?:de )?)' : '(?:banco (?:de |del )?|tarjeta (?:de )?)?'}${f.n})(?= |$)`), reCon: f.ambiguo ? new RegExp(`(?:^| )((?:con|tengo) (?:el |la |mi )?${f.n})(?= |$)`) : null }));

const VACIAS = new Set(`a al algo alguna algunas alguno algunos ahi ahora aca alla aqui asi aun aunque bien bueno buena buenas buenos busco buscame buscar cada che como comprar comprame con conviene cosa cosas cual cuales cuando cuanto cuanta cuantas cuantos dame de decime del desde descuento descuentos dia dias donde dos e el ella ellas ellos en encontrar es esa ese eso esta estan estar estas este esto estoy favor gastar gracias gustaria hasta hay hola hoy ir la las le les lo locales local los mas me mejor mejores mi mis mostrame mucho muy necesito ni no nos o oferta ofertas otra otras otro otros pagar pagando para pero poder podes podrias por porque precio promo promos promocion promociones puedo que queria quiero quisiera recomendas recomendame reintegro saber se ser si sin sobre solo son soy su sucursal sucursales tambien te tenes tengo tiene tienen todo todas todos tomar tu un una unas uno unos usar usarla usa uso va vale valen ver vez voy y ya yo zona cerca adheridos adheridas adherido barrio pesos plata lucas mil banco bancos tarjeta tarjetas billetera billeteras credito debito efectivo cuotas cuota interes tope manana pasado finde semana lunes martes miercoles jueves viernes sabado domingo link pagina oficial direccion direcciones ultimo ultima primera primero segunda segundo tercera tercero cuarta cuarto pide piden condiciones requisitos condicion requisito aplica sirve sirven funciona ayuda ayudame queda quedan algun ningun tanto anda andan dale ok listo genial noche tarde mediodia mio mia mios casa mama papa madre padre novia novio hijo hija hijos amigo amiga amigos barato barata baratos baratas nuevo nueva lugar lugares opcion opciones ayer siguiente siguientes quien aprovechar disponible disponibles vigente vigentes adherida estes comprarme llevar pasar pagarlo hacer hago tenemos hubiera habra`.split(/\s+/));

// ---------- Leer la pregunta ----------
const sumarDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const fechaCorta = (iso) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
const pesos = (n) => `$${Math.round(n).toLocaleString('es-AR')}`;

/** "hoy", "mañana", "el finde", "el viernes", "el 28", "28/12" -> fecha; '' si no nombra ningún día; 'mal' si no existe o ya pasó. */
export function leerFecha(crudo, hoy) {
  const t = normalizar(crudo);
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
  if (/\bpasado manana\b/.test(t)) return sumarDias(hoy, 2);
  if (/(?<!(?:la|esta|a la) )\bmanana\b/.test(t)) return sumarDias(hoy, 1);
  if (/\b(?:hoy|ahora|esta noche|esta tarde)\b/.test(t)) return hoy;
  if (/\b(?:finde|fin de semana)\b/.test(t)) return diaSemana(hoy) >= 6 ? hoy : sumarDias(hoy, 6 - diaSemana(hoy));
  const i = DIAS_LARGOS.findIndex((d) => new RegExp(`\\b${normalizar(d)}s?\\b`).test(t));
  return i >= 0 ? sumarDias(hoy, (i + 1 - diaSemana(hoy) + 7) % 7) : '';
}

/** "gastar 50 lucas", "$50.000", "80 mil" -> pesos; null si no habla de plata. */
export function leerMonto(crudo) {
  const t = String(crudo).toLowerCase();
  const m = /(\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(mil(?:lon(?:es)?)?|lucas?|k|palos?|pesos)?(?![\d%/])/g;
  for (const x of t.matchAll(m)) {
    const n = Number(x[2].replace(/\./g, '').replace(',', '.'));
    const u = x[3] ?? '';
    const v = n * (/^mil$|^luca|^k$/.test(u) ? 1000 : /^palo|^millon/.test(u) ? 1e6 : 1);
    if ((x[1] || u || v >= 1000) && v >= 100 && v <= 1e8) return v;
  }
  return null;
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
      (/^sin /.test(m[1]) || /\b(?:no tengo|no uso|menos|que no sea)\s*(?:el |la |mi |con )?$/.test(antes) || (/^(?:tengo|con) /.test(m[1]) && / no $/.test(antes)) ? sin : con).push(f.id);
      resto = `${resto.slice(0, m.index)} ${resto.slice(m.index + m[0].length)}`.replace(/ {2,}/g, ' ');
    }
  }
  return { con: [...new Set(con)], sin: [...new Set(sin)], resto: resto.trim() };
}

const nuevoCtx = () => ({ tema: null, fecha: null, con: [], sin: [], zona: '', monto: null, soloCuotas: false, vistos: [], ids: [], foco: null, mios: [], nunca: [], pidioZona: false });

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
  const setZonas = new Map([...zonas, 'CABA', 'Capital', 'Capital Federal', 'Ciudad de Buenos Aires', 'Microcentro', 'Once', 'Congreso', 'Tribunales', 'Abasto', 'Barrio Norte', 'Las Cañitas'].map((z) => [normalizar(z), z]));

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

  /** "mcdonlads", "farmasity": errores de tipeo contra lo más conocido. */
  function parecido(palabras) {
    for (const [lista, extra] of [[conocidos, 0], [comercios, 1]]) for (const largo of [3, 2, 1]) for (let i = 0; i + largo <= palabras.length; i++) {
      const q = palabras.slice(i, i + largo).join('');
      if (q.length < 5 || q.length > 40) continue;
      if (extra && (largo !== palabras.length || q.length < 7)) continue; // los poco conocidos, solo si es todo lo que escribió
      const tol = q.length >= 8 && !extra ? 2 : 1;
      let mejor = null;
      for (const [k, c] of lista) {
        if (Math.abs(k.length - q.length) > tol || k[0] !== q[0]) continue;
        const d = distancia(q, k);
        if (d <= tol && (!mejor || d < mejor.d || (d === mejor.d && c.bancos.size > mejor.c.bancos.size))) mejor = { d, c };
      }
      const a = mejor && antojoDe(mejor.c.n);
      if (a && a.com?.test(mejor.c.n) && ANTOJOS.indexOf(a) <= 1) return temaAntojo(a);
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

  const aceptaBanco = (p, ids) => ids.some((id) => loTengo(p, new Set([id])) && (p.entidad !== 'modo' || id === 'modo' || (p.meta?.bancos ?? []).includes(id)));

  /** Primer día (desde `fecha`) en que se puede usar. */
  function proxima(p, fecha) {
    for (let i = 0; i < 45; i++) { const f = sumarDias(fecha, i); if (estado(p, f).hoy) return f; }
    return null;
  }

  const ahorro = (p, monto) => (p.descuentoPct ? Math.min(monto * p.descuentoPct / 100, p.tope?.monto ?? Infinity) : 0);
  const RESTRICTIVOS = new Set(['nuevos', 'sueldo', 'jubilados', 'segmento']);
  function puntos(x, ctx, unico) {
    const { p } = x;
    const limita = p.requisitos?.some((r) => RESTRICTIVOS.has(r.tipo)) ? 30 : 0;
    const generico = /^(?:comercios?|locales|tiendas?|supermercados?|consulta)\b.*adherid|^consult/i.test(p.comercio) ? 25 : 0;
    const base = ctx.monto ? ahorro(p, ctx.monto) / ctx.monto * 100 : p.descuentoPct ? Math.min(p.descuentoPct, 60) : Math.min((p.cuotas ?? 0), 24) / 2;
    return base - limita - generico + (unico ? 0 : Math.min(fama(p), 10) * 4);
  }

  function elegir(ctx, op) {
    const { lista, aprox } = promosDe(ctx.tema, ctx.fecha);
    const mios = new Set([...op.bancos, ...ctx.mios]);
    const vistas = new Set();
    const todas = [];
    for (const p of lista) {
      if (!p) continue;
      if (ctx.con.length && !aceptaBanco(p, ctx.con)) continue;
      if (ctx.sin.includes(p.entidad) || ctx.nunca.includes(p.entidad)) continue;
      if (ctx.soloCuotas && !p.cuotas) continue;
      const k = claveVisible(p);
      if (vistas.has(k)) continue;
      vistas.add(k);
      const est = estado(p, ctx.fecha);
      todas.push({ p, est, tengo: ctx.con.length ? null : loTengo(p, mios), dia: est.hoy ? ctx.fecha : null });
    }
    // Un solo comercio: todas sus promos. Un antojo o rubro: la mejor de cada comercio.
    const unico = ctx.tema?.tipo === 'comercio' || (ctx.tema?.tipo === 'antojo' && ctx.tema.i <= 1);
    for (const x of todas) x.pts = puntos(x, ctx, unico);
    todas.sort((a, b) => b.pts - a.pts);
    const variar = (l) => {
      if (unico) return l;
      const c = new Set();
      return l.filter((x) => { const k = compacto(x.p.comercio); return !c.has(k) && c.add(k); });
    };
    const mias = todas.filter((x) => x.tengo !== false);
    const hoy = variar(mias.filter((x) => x.est.hoy));
    const despues = mias.filter((x) => !x.est.hoy);
    if (!hoy.length) for (const x of despues) x.dia = proxima(x.p, ctx.fecha);
    const luego = variar(despues.filter((x) => hoy.length || x.dia).sort((a, b) => (a.dia ?? '').localeCompare(b.dia ?? '') || b.pts - a.pts));
    const ajenas = variar(todas.filter((x) => x.tengo === false && x.est.hoy));
    return { todas, hoy, luego, ajenas, aprox, unico };
  }

  // ---------- Contestar ----------
  const cuandoTxt = (f, hoy) => (f === hoy ? 'hoy' : f === sumarDias(hoy, 1) ? 'mañana' : `el ${DIAS_LARGOS[diaSemana(f) - 1]} ${fechaCorta(f)}`);
  const que = (p) => (p.descuentoPct === 100 ? 'gratis' : [p.descuentoPct ? `${p.descuentoPct}%` : '', p.cuotas ? `${p.cuotas} cuotas sin interés` : ''].filter(Boolean).join(' y ')) || p.titulo;
  const mostrar = (x) => ({ ...presentar({ p: x.p, est: x.est, tengo: x.tengo }), ...(x.dia ? { usarEl: x.dia } : {}) });
  const enTema = (tema) => (!tema ? '' : tema.tipo === 'comercio' || tema.i <= 1 ? ` en ${tema.nombre}` : ` para ${tema.nombre.toLowerCase()}`);
  const listar = (ids) => ids.map(nombreDe).join(', ').replace(/, ([^,]+)$/, ' y $1');
  const urlOk = (u) => /^https?:\/\//.test(u ?? '');
  const digoAdheridos = (p) => /(?:locales|comercios|sucursales|tiendas) adherid/i.test(`${p.titulo} ${p.condiciones ?? ''}`);

  const km = (a, b) => {
    const r = Math.PI / 180; const x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r); const y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371;
  };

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
      // Los bancos usan el nombre oficial del barrio; la gente, el de siempre.
      const oficial = { microcentro: 'san nicolas', tribunales: 'san nicolas', once: 'balvanera', congreso: 'balvanera', abasto: 'balvanera', 'barrio norte': 'recoleta', 'las canitas': 'palermo' }[z] ?? z;
      const re = new RegExp(`\\b${oficial}\\b`);
      // Se mira la localidad, no la calle: "Belgrano" no es "Av. Belgrano 1696, Monserrat".
      const lugar = (x) => normalizar([x[1], x[2], ...x[0].split(',').slice(1)].join(' '));
      const en = l.filter((x) => (caba ? /capital federal|ciudad autonoma|\bcaba\b/.test(lugar(x)) : re.test(lugar(x))))
        .sort((a, b) => Number(normalizar(b[1]) === oficial) - Number(normalizar(a[1]) === oficial));
      return { ...base, zona: ctx.zona, enZona: en.length, lista: en.slice(0, 40).map((x) => fila(x)) };
    }
    if (op.ubicacion) {
      const cerca = l.filter((x) => x[3] !== null).map((x) => [x, km(op.ubicacion, { lat: x[3], lon: x[4] })]).sort((a, b) => a[1] - b[1]).slice(0, 8);
      if (cerca.length) return { ...base, cerca: true, lista: cerca.map(([x, d]) => fila(x, d)) };
    }
    return { ...base, lista: l.length <= 6 ? l.map((x) => fila(x)) : [], pedirZona: l.length > 6 };
  }

  const SUGERENCIAS = ['Quiero comer un Mac', 'Súper para mañana', 'Cargar nafta', '¿Qué hay de bueno hoy?'];
  const simple = (texto, chips = SUGERENCIAS, extra = {}) => ({ texto, promos: [], locales: null, enlaces: [], chips, ...extra });

  /** Sobre una promo ya mostrada: tope, vencimiento, qué pide, locales, link. */
  async function sobreLaPromo(t, ctx, op, n) {
    const previas = ctx.ids.map((id) => promos.find((p) => p.id === id)).filter(Boolean);
    if (!previas.length) return null;
    const orden = [/\b(?:primer[ao]?|1)\b/, /\b(?:segund[ao]|2)\b/, /\b(?:tercer[ao]?|3)\b/, /\b(?:cuart[ao]|4)\b/].findIndex((re) => re.test(t));
    const p = previas[/\bultim[ao]\b/.test(t) ? previas.length - 1 : orden >= 0 ? orden : n.con.length ? previas.findIndex((x) => aceptaBanco(x, n.con)) : Math.max(0, previas.findIndex((x) => x.id === ctx.foco))];
    if (!p) return null;
    ctx.foco = p.id;
    const quien = `**${que(p)}** en ${p.comercio} con ${nombreDe(p.entidad)}`;
    const enlace = p.url ? [{ texto: `Ver en la página de ${nombreDe(p.entidad)}`, url: p.url }] : [];
    const chips = ['¿Qué locales?', '¿Hasta cuándo?', '¿Qué tope tiene?'];
    if (/\b(?:link|pagina|web|oficial|publicacion|sitio)\b/.test(t)) return simple(p.url ? `Esta es la publicación del banco de ${quien}:` : `${quien}: el banco no publica un link para esta promo.`, [], { enlaces: enlace });
    if (/\btope\b|\bcuanto (?:me )?(?:devuelven|descuentan|reintegran)\b/.test(t)) return simple(p.tope?.monto ? `${quien} tiene un tope de **${pesos(p.tope.monto)}**${/diari|seman|mensu|compra|vigencia|operaci|transacc/i.test(p.tope.frecuencia ?? '') ? ` (${p.tope.frecuencia.toLowerCase()})` : ''}.${p.descuentoPct ? ` Lo aprovechás entero gastando ${pesos(p.tope.monto / p.descuentoPct * 100)}.` : ''}` : `El banco no informa un tope para ${quien}.`, chips.slice(0, 2));
    if (/\b(?:hasta cuando|vence|vencimiento|termina|vigencia)\b/.test(t)) { const u = ultimoDia(p); return simple(u ? `${quien}: el último día para usarla es **${cuandoTxt(u, op.hoy)}**.` : `El banco no publica fecha de fin para ${quien}.`, [chips[0], chips[2]]); }
    if (/\b(?:como (?:la |lo |se )?(?:uso|usa|usar|pago|hago|funciona|es)|condicion\w*|requisitos?|letra chica|pide|piden|necesito|medios?|explicame|detalles?)\b/.test(t)) {
      const pide = (p.requisitos ?? []).map((r) => r.texto.toLowerCase());
      const partes = [`${quien[0].toUpperCase()}${quien.slice(1)}.`, pide.length ? `Pide: ${pide.join('; ')}.` : '', p.condiciones ? `Dice el banco: “${p.condiciones}”` : pide.length ? '' : 'El banco no publica más condiciones.'];
      return simple(partes.filter(Boolean).join(' '), chips.slice(0, 2), { enlaces: p.condiciones ? [] : enlace });
    }
    return null;
  }

  async function responder(entrada, previo = null, opciones = {}) {
    const op = { bancos: [], ...opciones };
    const crudo = String(entrada ?? '').slice(0, LARGO_MAX);
    const ctx = { ...nuevoCtx(), ...(previo ?? {}) };
    const fin = (r) => ({ ...r, ctx });
    if (pareceTarjeta(crudo)) return fin(simple('Eso parece un número de tarjeta o de cuenta. **No me lo pases**: no lo necesito y no lo guardé. Decime solo el nombre del banco.', ['Promos con Galicia', 'Promos con Mercado Pago']));
    let t = normalizar(crudo.replace(/<[^>]*>/g, ' '));
    if (!t) return fin(simple(/\S/.test(crudo) ? 'No te entendí. Escribime qué querés comprar o a dónde vas.' : 'Contame qué querés comprar o a dónde vas.'));

    // ---- Charla ----
    if (/^(?:muchas )?(?:gracias|genial|buenisimo|perfecto|joya|barbaro|dale gracias|ok|okey|listo|dale)(?: (?:gracias|che|genio|crack))*$/.test(t)) return fin(simple('¡De nada! Antes de pagar, fijate que la promo te aparezca en la app del banco.', []));
    if (/^(?:chau|adios|nos vemos|hasta luego)\b/.test(t)) return fin(simple('¡Chau! Buenas compras.', []));
    const saluda = /^(?:hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|hey|que tal)\b/.test(t);
    if (saluda) t = t.replace(/^(?:hola|buenas (?:tardes|noches)|buen(?:os)? dias?|buenas|hey|que tal)\b(?: (?:como (?:estas|va|andas)|che|que tal))*/, '').trim();
    if (saluda && !t) return fin(simple('¡Hola! Decime qué querés comprar o a dónde vas y te busco la promo. Por ejemplo:'));
    if (/^(?:ayuda|ayudame|que (?:podes|sabes) hacer|como (?:funcionas|te uso|funciona(?: esto)?)|quien sos|sos (?:una? )?(?:ia|robot|bot|humano|persona)).*$/.test(t)) return fin(simple('Busco entre las promos de los bancos y billeteras que lee la app. Preguntame por un lugar (“Farmacity”), un antojo (“pizza”), un día (“el viernes”), un banco (“con Galicia”) o una compra (“voy a gastar 50 mil en el súper”). Si el banco publica los locales adheridos, también te digo cuáles son. Soy un programa: tus preguntas no salen de este dispositivo.'));

    // ---- Qué pide ----
    const sigue = Boolean(ctx.tema || ctx.ids.length);
    const leida = leerFecha(crudo, op.hoy);
    const fecha = leida === 'mal' ? '' : leida;
    const monto = leerMonto(crudo);
    const bancos = leerBancos(t);
    const pideLocales = /\b(?:locales|local|sucursal(?:es)?|direccion(?:es)?|adherid[oa]s?|donde (?:queda|quedan|puedo|esta|estan|hay|es|vale|sirve)|mas cerca(?:no|na|nos)?|cerca (?:mio|mia|de mi|de aca|de casa)|cerca|ubicacion|en que lugar(?:es)?)\b/.test(t) || /^(?:y )?(?:a )?donde$/.test(t);
    const pideCerca = /\bcerca (?:mio|mia|de mi|de aca|de casa)\b|\bmi ubicacion\b|\bmas cerca\b|\bcerca$/.test(t);
    const pideMas = /^(?:mostrame |dame |ver |hay |tenes |y |alguna |que )*(?:mas|otras?|siguientes?)(?: (?:promos?|opciones|ofertas?|alternativas?|resultados))?$/.test(t);
    const soloCuotas = /\bcuotas\b/.test(t);
    const sinFechas = bancos.resto.replace(/\b(?:el|dia) \d{1,2}\b(?: de \w+)?|\b\d+\b/g, ' ').replace(/\bcerca(?: (?:mio|mia|de mi|de aca|de casa))?\b(?! de \w)|\bmi ubicacion\b/g, ' ').replace(/ {2,}/g, ' ').trim();
    // "¿qué hay de bueno hoy?", "¿qué promos hay con Ualá?": empieza de nuevo, sin el tema anterior.
    const general = /\b(?:que hay (?:de bueno|hoy|manana|para hoy|para manana)|que (?:promos?|descuentos?|ofertas?) (?:hay|tengo|tenes)|que me recomendas|(?:las )?mejores (?:promos?|descuentos?|ofertas?)|lo mejor|promos? (?:de hoy|del dia|para hoy|con)|recomendame algo)\b|^(?:ver )?(?:promos?|descuentos?|promociones|bancos?)$/.test(t);
    const enDia = /\b(?:en|super|supermercado|supermercados|tienda) dia\b(?! \d)|^dia\b(?! (?:de|del|\d))/.test(t); // el supermercado Día
    const respuestaZona = ctx.pidioZona || sigue ? leerZona(sinFechas.replace(/^(?:y )?(?:(?:estoy|vivo|ando|soy) )?(?:en|por|de|cerca de) /, ''), false) : null;
    const soloZona = respuestaZona && !respuestaZona.resto.trim();
    let tema = soloZona ? null : enDia ? { ...temaComercio('dia', 'Día'), usado: 'dia' } : leerTema(sinFechas);
    // La zona se busca en lo que no es el comercio.
    let zona = soloZona ? respuestaZona : leerZona(tema?.usado ? sinFechas.replace(tema.usado, ' ').replace(/ {2,}/g, ' ').trim() : sinFechas, Boolean(tema || ctx.tema));
    let zonaRara = '';
    if (!tema && !zona && !pideMas && !enDia) {
      const sueltas = sinFechas.split(' ').filter((w) => w.length > 1 && !VACIAS.has(w));
      if (sueltas.length) {
        tema = parecido(sueltas);
        // Preguntas sobre lo ya mostrado: se contestan antes de salir a buscar palabras sueltas.
        if (!tema) { const r = await sobreLaPromo(t, ctx, op, bancos); if (r) return fin(r); }
        const q = sueltas.slice(0, 4).join(' ');
        if (!tema && sigue && sueltas.length <= 3 && (pideLocales || ctx.pidioZona)) zonaRara = q.slice(0, 40);
        else if (!tema) {
          // Solo si coincide todo lo que escribió: con palabras sueltas de cualquier pregunta saldría cualquier cosa.
          const hallada = q.length >= 3 && conTexto(q).length ? q : null;
          if (!hallada) return fin(simple(`No encontré promos de “${sueltas.slice(0, 6).join(' ').slice(0, 60)}”. Yo solo sé de descuentos: probá con el nombre del lugar o con lo que querés comprar.`, SUGERENCIAS));
          tema = { tipo: 'texto', q: hallada, nombre: `“${hallada}”` };
        }
      }
    }
    // "Simmons en Narnia": un lugar que no conocemos se avisa, en vez de ignorarlo.
    if ((tema?.tipo === 'comercio' || tema?.i <= 1) && tema.usado && !zona) {
      const lugar = /\ben (?:el |la )?([a-z ]{4,30})$/.exec(sinFechas.replace(tema.usado, ' ').replace(/ {2,}/g, ' ').trim())?.[1];
      if (lugar && !lugar.split(' ').some((w) => VACIAS.has(w)) && !antojoDe(lugar)) zonaRara = lugar;
    }
    if (tema) delete tema.usado;

    // ---- Sin tema nuevo: ¿es sobre lo que ya mostré? ----
    if (!tema && !fecha && !monto && !pideMas && !pideLocales) {
      const r = await sobreLaPromo(t, ctx, op, bancos);
      if (r) return fin(r);
    }

    if (!tema && !fecha && !monto && !zona && !zonaRara && !general && !pideMas && !pideLocales && !soloCuotas && !leida && !bancos.con.length && !bancos.sin.length && !/\bmis (?:bancos|tarjetas)\b/.test(t)) return fin(simple('No te entendí. Escribime qué querés comprar o a dónde vas.'));

    // ---- Actualizar la charla ----
    if (/\btengo\b/.test(t)) { // "tengo Ualá", "no tengo Galicia": vale para toda la charla
      ctx.mios = [...new Set([...ctx.mios, ...bancos.con])]; ctx.nunca = [...new Set([...ctx.nunca, ...bancos.sin])].filter((x) => !bancos.con.includes(x)); ctx.mios = ctx.mios.filter((x) => !bancos.sin.includes(x));
      if (bancos.con.length) ctx.con = [];
      bancos.con = bancos.con.length && !tema && !sigue ? bancos.con : []; bancos.sin = [];
    }
    const misBancos = [...op.bancos, ...ctx.mios];
    if (general && !tema) { ctx.tema = null; ctx.fecha = null; ctx.con = []; ctx.sin = []; ctx.monto = null; ctx.soloCuotas = false; ctx.vistos = []; }
    ctx.foco = null; ctx.pidioZona = false;
    const algoNuevo = tema || fecha || monto || bancos.con.length || bancos.sin.length || soloCuotas;
    if (tema) {
      const engancha = /^y\b/.test(t); // "¿y en Coto?" conserva el día y el banco
      if (!engancha) { ctx.fecha = null; ctx.con = []; ctx.sin = []; ctx.monto = null; }
      ctx.tema = tema; ctx.soloCuotas = soloCuotas; ctx.vistos = [];
    } else if (algoNuevo) ctx.vistos = [];
    if (fecha) ctx.fecha = fecha;
    if (!ctx.fecha || ctx.fecha < op.hoy) ctx.fecha = op.hoy;
    if (monto) ctx.monto = monto;
    if (bancos.con.length) { ctx.con = bancos.con; ctx.sin = ctx.sin.filter((x) => !bancos.con.includes(x)); }
    if (bancos.sin.length) { ctx.sin = [...new Set([...ctx.sin, ...bancos.sin])]; ctx.con = ctx.con.filter((x) => !bancos.sin.includes(x)); }
    if (soloCuotas) ctx.soloCuotas = true;
    if (zona) ctx.zona = zona.z; else if (pideCerca || zonaRara) ctx.zona = '';

    // ---- Buscar ----
    let r = elegir(ctx, op);
    let antes = leida === 'mal' ? 'Esa fecha no la puedo mirar, así que te muestro la de hoy. ' : zonaRara ? `No reconozco “${zonaRara}” como barrio o localidad. ` : '';
    if (!r.todas.length && (ctx.con.length || ctx.sin.length || ctx.soloCuotas)) {
      const alt = elegir({ ...ctx, con: [], sin: [], soloCuotas: false }, op);
      if (alt.todas.length) {
        antes += `No hay promos${enTema(ctx.tema)}${ctx.con.length ? ` con ${listar(ctx.con)}` : ''}${ctx.soloCuotas ? ' en cuotas' : ''}. Sí con otros medios. `;
        ctx.con = []; ctx.sin = []; ctx.soloCuotas = false; r = alt;
      }
    }
    const cuando = cuandoTxt(ctx.fecha, op.hoy);
    const Cuando = cuando[0].toUpperCase() + cuando.slice(1);
    const donde = enTema(ctx.tema);
    const conBanco = ctx.con.length ? ` con ${listar(ctx.con)}` : '';

    // Lo que se muestra, según lo que haya.
    let grupo; let intro;
    const mirarLocales = pideLocales || zona || pideCerca;
    if (r.hoy.length) {
      grupo = r.hoy;
      const m = r.hoy[0]; const n = r.hoy.length;
      const total = n === 1 ? '1 promo' : r.unico ? `${n} promos` : `promos en ${n.toLocaleString('es-AR')} lugares`;
      const plata = ctx.monto && m.p.descuentoPct ? ` Gastando ${pesos(ctx.monto)}, te ahorrás **${pesos(ahorro(m.p, ctx.monto))}**${m.p.tope?.monto && ctx.monto * m.p.descuentoPct / 100 > m.p.tope.monto ? ' (llegás al tope)' : m.p.tope?.monto ? '' : ', si no tiene tope: el banco no lo informa'}.` : '';
      intro = `${Cuando} ${misBancos.length && !ctx.con.length ? 'tenés' : 'hay'} ${total}${donde}${conBanco}. ${n === 1 ? 'Es' : 'La que más conviene es'} **${que(m.p)}**${r.unico ? '' : ` en ${m.p.comercio}`}${ctx.con.length === 1 && m.p.entidad === ctx.con[0] ? '' : ` con ${nombreDe(m.p.entidad)}`}.${plata}`;
      if (r.aprox) intro = `No encontré promos de ${ctx.tema.nombre} en particular, pero sí del mismo rubro. ${intro.replace(donde, '')}`;
    } else if (r.luego.length) {
      grupo = r.luego;
      const m = r.luego[0];
      intro = `${Cuando} no ${misBancos.length && !ctx.con.length ? 'tenés' : 'hay'} promos${donde}${conBanco}. La próxima es **${cuandoTxt(m.dia, op.hoy)}**: ${que(m.p)}${r.unico ? '' : ` en ${m.p.comercio}`} con ${nombreDe(m.p.entidad)}.`;
    } else if (r.ajenas.length) {
      grupo = r.ajenas;
      intro = `Con tus bancos no hay promos${donde}. ${Cuando} hay con otros, por ejemplo ${que(r.ajenas[0].p)} con ${nombreDe(r.ajenas[0].p.entidad)}:`;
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
      const aca = ctx.zona ? `en ${ctx.zona}` : 'cerca tuyo';
      if (cerca.length) {
        grupo = cerca.map(({ x }) => x);
        const m = grupo[0];
        intro = `${m.dia ? cuandoTxt(m.dia, op.hoy).replace(/^./, (c) => c.toUpperCase()) : Cuando} hay ${cerca.length === 1 ? '1 lugar' : `${cerca.length} lugares`}${donde}${conBanco} con local adherido ${aca}:`;
        locales = { banco: [...new Set(cerca.map(({ l }) => l.banco))].join(', '), total: cerca.length, varios: true, lista: cerca.flatMap(({ x, l }) => l.lista.slice(0, 3).map((f) => ({ ...f, comercio: x.p.comercio }))) };
      } else intro = `No encontré locales adheridos publicados ${aca}${donde}. Sin contar la zona: ${intro[0].toLowerCase()}${intro.slice(1)}`;
    }
    // ¿Quién publica los locales de este comercio? Si ninguna de las de ese día, se mira el resto.
    const nombreTema = ctx.tema?.tipo === 'comercio' ? ctx.tema.n.replace(/ /g, '') : '';
    const exacto = (x) => !nombreTema || compacto(x.p.comercio) === nombreTema;
    let publica = null;
    if (r.unico && !locales) {
      const con = (l) => l.filter((x) => x.p.locales).sort((a, b) => Number(exacto(b)) - Number(exacto(a)))[0];
      publica = con(grupo) ?? (mirarLocales ? con(r.luego) ?? con(r.ajenas) ?? con(r.todas) : null);
      if (publica && !mirarLocales && !exacto(publica)) publica = null;
    }
    if (mirarLocales && publica) {
      if (!publica.dia) publica.dia = proxima(publica.p, ctx.fecha);
      if (grupo[0] !== publica) intro = `Los locales los publica ${nombreDe(publica.p.entidad)}, que tiene ${que(publica.p)}${donde}${publica.dia ? ` (${cuandoTxt(publica.dia, op.hoy)})` : ''}${publica.tengo === false ? ', aunque no figura entre tus bancos' : ''}.`;
      grupo = [publica, ...grupo.filter((x) => x !== publica && x.p.locales?.a === publica.p.locales.a)];
    }

    const nuevas = pideMas ? grupo.filter((x) => !ctx.vistos.includes(x.p.id)) : grupo;
    if (!nuevas.length) return fin(simple(`Esas son todas${donde}${conBanco}.`, ['¿Y mañana?', '¿Qué hay de bueno hoy?']));
    const tanda = nuevas.slice(0, mirarLocales && r.unico ? 2 : POR_TANDA);
    ctx.vistos = [...(pideMas ? ctx.vistos : []), ...tanda.map((x) => x.p.id)].slice(-200);
    ctx.ids = tanda.map((x) => x.p.id);
    if (pideMas) intro = `Más promos${donde}${conBanco}:`;

    if (publica && !pideMas) {
      locales = await localesDe(publica.p, ctx, op);
      if (locales) {
        locales.comercio = r.unico && ctx.tema.i <= 1 ? ctx.tema.nombre : locales.comercio;
        const de = `${locales.banco} publica **${locales.total.toLocaleString('es-AR')} ${locales.total === 1 ? 'local adherido' : 'locales adheridos'}** de ${locales.comercio}`;
        if (locales.zona) intro += locales.enZona ? ` ${de}; en ${locales.zona} ${locales.enZona === 1 ? 'hay 1' : `hay ${locales.enZona}`}:` : ` ${de}, pero ninguno figura en ${locales.zona}. Probá con otro barrio.`;
        else if (locales.cerca) intro += ` ${de}. Los más cercanos:`;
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
    if (!misBancos.length && !ctx.con.length && !previo && !locales && !enlaces.length) intro += ' Si me decís qué bancos tenés, te muestro solo lo que podés usar.';
    intro = (antes + intro).replace(/: (?=[A-ZÁÉÍÓÚ¿])/g, '. '); // si después sigue otra oración, no va dos puntos

    const chips = [];
    if (locales?.pedirZona) chips.push({ texto: 'Usar mi ubicación', accion: 'ubicacion' });
    else if (!mirarLocales && !locales && r.unico && r.todas.some((x) => x.p.locales)) chips.push('¿Qué locales?');
    if (nuevas.length > tanda.length) chips.push('Ver más');
    if (ctx.fecha === op.hoy) chips.push('¿Y mañana?');
    if (!misBancos.length && !ctx.con.length) chips.push({ texto: 'Elegir mis bancos', accion: 'bancos' });
    else chips.push('¿Hasta cuándo?');
    return fin({ texto: intro, promos: tanda.map(mostrar), locales, enlaces, chips: chips.slice(0, 4) });
  }

  return { responder };
}
