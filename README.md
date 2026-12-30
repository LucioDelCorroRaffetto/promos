# El Club de la Rata

Junta las promos y descuentos bancarios de Argentina (banco, comercio, % de descuento, tope,
días y vigencia), las mantiene al día solas y te dice, para un comercio, **si la promo es para
hoy o para otro día** y **si tenés ese banco o no**.

Sin dependencias: solo Node 20+. No hay que instalar nada (`npm install` no hace falta).

## Usarla

```powershell
npm run actualizar     # lee las páginas oficiales de los bancos (~1 h 45 min)
npm start              # abre la web en http://127.0.0.1:4321
```

En la web: buscá `mcdonalds`, `coto`, `farmacia`… y marcá en **Mis bancos** los que tenés
(se guarda en tu navegador). Cada promo muestra **Hoy sí** / **otro día: viernes** y
**Lo tenés** / **No tenés BBVA**.

Para verla desde el celular en tu wifi: `$env:HOST="0.0.0.0"; npm start` y entrá a
`http://<IP-de-tu-PC>:4321`.

## Cómo se mantiene al día

`npm run actualizar` lee cada fuente y la compara con lo que ya hay en `data/promos.json`:

| Caso | Qué hace |
|---|---|
| Promo nueva en la fuente | La agrega |
| Cambió el %, tope, días, vigencia… | La corrige y anota qué campo cambió |
| Venció (`hasta` < hoy) | La borra |
| Ya no está en la fuente (lectura completa) | La borra |
| La fuente falló | Deja las que había (solo borra las vencidas) |

Cada promo guarda `verificadaEl` (última vez que la vimos en la página del banco).

### Se maneja sola

- **Todos los días** (tarea programada) relee los bancos: las promos del mes nuevo entran solas y
  las del mes que terminó se borran al vencer.
- **Guardia anti-vaciado:** si un banco trae menos de la mitad de las promos vigentes que había
  (por ejemplo porque cambió su página), no se borra nada y queda avisado.
- **Revisión mensual:** en Galicia el detalle (tope, inicio) se vuelve a pedir cada 30 días aunque
  el listado no cambie. Primero se piden las nuevas o cambiadas.
- **Candado:** si ya hay una actualización corriendo, la otra sale sin tocar nada.
- **Respaldo:** antes de cada corrida copia `data/promos.json` a `data/promos.respaldo.json`.
- **Log** en `actualizar.log`, rotado a `actualizar.log.1` al pasar 1 MB.
- **Avisos:** la web muestra un cartel si un banco lleva más de 2 días sin actualizarse, si su
  última lectura falló o si trajo sospechosamente pocas promos. Si falla 3 días seguidos, el log
  lo marca: seguramente hay que ajustar `src/fuentes/<banco>.js`.

Variantes:

```powershell
npm run actualizar:rapido        # 2 páginas por banco, para probar
node src/actualizar.js galicia   # una sola fuente
```

### Que lo haga solo todos los días

```powershell
powershell -ExecutionPolicy Bypass -File scripts\programar-tarea.ps1
```

Crea la tarea "Promos - actualizar" en el Programador de tareas de Windows (7:00 todos los días;
si la PC estaba apagada, corre al prenderla). Ya está creada en tu PC. Para sacarla: mismo
comando con `-Quitar`.

## Fuentes y reglas de juego

Solo se leen **páginas públicas oficiales**, con las mismas APIs que usan los buscadores de
cada banco, sin login, identificándose con un User-Agent propio y con pausas:

| Entidad | De dónde | Pausa | Notas |
|---|---|---|---|
| BBVA | `go.bbva.com.ar/willgo/fgo/API/v3/communications?rubros=<id>` | 10 s (lo pide su robots.txt) | ~1500 promos, recorridas por categoría para tener el rubro oficial (~85 pedidos, ~15 min). `diasPromo` viene lunes primero. |
| Galicia | `loyalty.bff.bancogalicia.com.ar/api/portal/personalizacion/v1/promociones/catalogo` | 1 s | ~3000 promos. Tope e inicio salen del detalle: se piden solo para promos nuevas o cambiadas, máx. 400 por corrida. |
| Santander | `www.santander.com.ar/bff-benefits/brands` y `/brands/<id>` | 1 s | ~1000 marcas, 1 pedido por marca (~20 min). Id = `santander:<publicación>-<marca>` porque una misma promo se repite en muchos comercios. |
| Banco Provincia | página `cuentadni/contenidos/cdniBeneficios/` + `/cuentadni/Home/GetBeneficioData2` | 1 s | Solo Cuenta DNI (~25 promos). Fechas sacadas del legal. |
| Banco Nación | catálogo del backend que usa el buscador de Semana Nación (`backend.activx.production.digiventures.la/api/promotions?bank=bna-semananacion`) | 1 pedido (~40 MB) | ~420 promos vigentes. Ese host no tiene robots.txt; semananacion.com.ar prohíbe su propio `/api` pero no este host. Se decidió usarlo. Si falla, lee la portada (~30). |
| Macro | API de promos que usa su buscador (`rewards-handler.playdigital.com.ar/slots`, filtrada por el banco) | — | ~2800 promos en 1 pedido. |
| Supervielle | catálogo embebido en `supervielle.com.ar/personas/beneficios` | — | ~300 promos en 1 pedido. Sin url por promo. |
| Banco Ciudad | API del buscador `beneficios_rest/beneficios/busqueda` (POST) | 1 s | ~1150; el detalle (vigencia) se completa de a 300 por día. |
| Comafi | plataforma `promocionescomafi.com` (`/json/apps/benefits.aspx`) | 1 s | ~200; tope desde la página de cada promo. |
| Banco Patagonia | tienda de beneficios `ahorrosybeneficios.bancopatagonia.com.ar` (HTML) | 1,5 s | ~210; % por segmento, se guarda el máximo. |
| MODO | sitemap y páginas públicas de `modo.com.ar/promos` (sin `/api/`) | 1 s | 1000 páginas por día; recuerda los slugs vencidos en `data/modo-vistos.json`. La primera vuelta completa lleva ~1 mes. |
| Naranja X | API pública de promociones (`public-promotions.apinaranja.com`) | 1 s | ~42 mil planes (cada plan de cuotas es una promo), ~21 min. |
| Ualá | `__NEXT_DATA__` de `uala.com.ar/promociones` | — | ~10 promos. |
| Prex | `__NEXT_DATA__` de `prexcard.com.ar/promociones` + página de cada promo | 1 s | ~13 promos. |
| Personal Pay | `__NEXT_DATA__` de `personal.com.ar/pay/beneficios` (personalpay.com.ar redirige ahí) | — | ~200 promos en 1 pedido. Sin url por promo. |
| ICBC, Credicoop, Hipotecario, Santa Fe, Entre Ríos, San Juan, Santa Cruz, Bancor, Corrientes, Columbia, BPN, Chubut, Santiago del Estero, Bica, Piano, Dino, YOY, Buepp, Montemar | plataforma de MODO (`rewards-handler.playdigital.com.ar/slots`, un lector por banco en `playdigital.js`) | — | Solo las promos que se pagan con MODO; las generales de MODO llevan `meta.general`. Sumar un banco = una línea en `BANCOS`. |
| Brubank | página `brubank.com/beneficios` (HTML) | — | ~100 promos; sin fechas. |
| Coto | JSON de su página de descuentos (`/rest/model/atg/actors/cProfileActor/getPromocionesMulticanal`) | — | ~80 promos de muchos bancos, billeteras (incluye Mercado Pago) y tarjetas. |
| Día | bloque de promos de `diaonline.supermercadosdia.com.ar/medios-de-pago-y-promociones` | — | ~20; % y vigencia salen del legal. |
| Carrefour | GraphQL público de su tienda (`/_v/segment/graphql/v1`, GetPromotions/GetBanks/GetCards) | 1,2 s | ~30; incluye Mercado Pago, Carrefour Banco y Club La Nación. |
| Clarín 365 (club, **apagado**) | la API de su buscador (`365.clarin.com/api/v1/search/companies`) | 1 pedido (~1,4 MB) | ~900 comercios, ~1100 promos; sin fechas. Separa 365 Clásica de 365 Plus. |
| Club La Nación (club, **apagado**) | mapa del sitio (`club.lanacion.com.ar/sitemap-cuentas.xml`) y el JSON embebido en la página de cada comercio | 1 s | ~550 comercios. Hasta 300 páginas por día (~6 min); completo al segundo día y después un repaso semanal. |
| Club La Voz, Córdoba (club) | `club.lavoz.com.ar/beneficios?page=N` y la página de cada comercio | 1 s | 240 comercios. Carga los 2x1 como "50": se corrige con el texto. |
| Club La Gaceta, Tucumán (club, **apagado**) | `club.lagaceta.com.ar`: rubros, su "ver más" y la página de cada beneficio | 1 s | ~230 beneficios. |
| Club El Día, La Plata (club) | `club.eldia.com/Home/Buscar?page=N` y la ficha de cada beneficio | 1 s | ~55 beneficios; sin fechas. |

Se respeta `robots.txt`: por ejemplo MODO prohíbe `/api/`, así que no se usa. La excepción
consciente es el catálogo de Nación (ver la tabla).
Una vez por día alcanza: las promos cambian por semana o por mes.

**Clubes de beneficios** (`src/fuentes/clubes.js` tiene lo que comparten): cada uno es una entidad de tipo `club`, aparte de los bancos.
Los 2x1 van sin porcentaje, el nivel de credencial (Plus, Premium, Black) sale como condición, y los detalles ya leídos se guardan y se
repasan de a poco para no alargar la corrida. Se leen sin login y sin bajar sus logos. Sobre los términos (revisados el 30/12/2026): los de
Clarín, La Nación y La Gaceta prohíben republicar el contenido **del diario** y nombran ese sitio, no el del club; los reglamentos de los clubes no
dicen nada de leer el catálogo. Eso no es un permiso, así que esos tres están programados pero **apagados** (`EN_PAUSA` en `src/fuentes/index.js`);
se leen solo La Voz y El Día. Si alguno pide que no se use, se pasa también a `EN_PAUSA`.

**No se pudieron sumar** (sin fuente pública usable, o no lo permiten): MÁS OSDE (se ve sin login, pero el "Acuerdo con el usuario" de `www.osde.com.ar` prohíbe copiar
y divulgar su contenido), CencoPay (los términos de uso de `cencopay.ar` prohíben copiar y publicar su contenido), el catálogo propio de Mercado Pago (solo con login en la app;
sus promos en Coto, Día y Carrefour sí entran),
ICBC (su sitio de beneficios no responde), Credicoop (pide token de sesión), Hipotecario (sin datos
estructurados) y Binance (no
publica sus promos y bloquea lectores automáticos).

## En internet

Publicada en **https://luciodelcorroraffetto.github.io/promos/** (GitHub Pages, gratis).
La nube se cuida sola: si GitHub se saltea la lectura de las 0:23, la hace la corrida siguiente (1:47, 3:17, 7:07, 8:23, 9:23, 10:37 y después cada 3 horas); los horarios se
renuevan para que no se apaguen, y si un banco falla se vuelve a leer al final de la corrida (a los 2 y a los 10 minutos) y en cada corrida del resto del día. `src/diagnostico.js` anota por qué falló (rechazo, caída, red, mudanza o cambio de página) en el log y en `promos.json`. Si falla 3 días seguidos, la corrida queda en rojo (GitHub avisa por mail).
Las condiciones (`src/requisitos.js`) y los vencimientos se calculan al armar la web, contando los días útiles.

GitHub Actions (`.github/workflows/actualizar.yml`) lee los bancos todos los días después de medianoche, guarda los datos
comprimidos en la rama `datos` y vuelve a publicar la web. La versión publicada es estática: la arma
`node scripts/construir-web.js` y la búsqueda corre en el navegador. Para correrla a mano: pestaña Actions →
"Actualizar promos y publicar" → Run workflow.

## Bancos que solo atienden desde Argentina

Banco Patagonia responde a la nube "Este sitio solo está disponible desde Argentina" (GitHub corre en el exterior). Se lee desde una PC
en Argentina con `npm run desde-pc`: usa el mismo lector, sube lo leído a la rama `desde-pc` y la nube lo toma en su próxima corrida.
Para que corra sola todos los días a las 12:00: `powershell -ExecutionPolicy Bypass -File scripts\programar-tarea.ps1 -DesdePC` (agregando `-Quitar` se borra).
La lista sale sola: entra cualquier banco que conteste algo así, y sale si la nube vuelve a poder leerlo. Si pasan 3 días sin
lectura, llega el aviso por mail.

## A qué hora publican los bancos

Casi ningún banco informa la hora, así que se deduce (`src/horarios.js`): en cada corrida se releen los que tardan segundos y se anota
entre qué dos lecturas apareció cada tanda de promos (`fuentes.<banco>.apariciones`, 90 días). Banco Nación sí informa la hora de carga.
El resumen sale al final del log de cada corrida, o con `npm run horarios`. De los que tardan minutos (Galicia, BBVA, Santander, Naranja X, MODO)
solo se sabe el día. La lectura general va después de medianoche porque ahí aparecen las promos que arrancan ese día.

## Portada, tapas e íconos

- **Portada:** `src/portada-datos.js` elige unas 2700 promos (las mejores de cada rubro y banco para cada día) y `src/portada.js` arma las filas.
- **Mi semana:** `src/semana.js` elige, para súper, nafta, farmacia y comida, el mejor de los próximos 7 días según los bancos y un monto editable; `public/semana-vista.js` lo dibuja.
  Ordena por lo que se ahorra en esa compra (con el tope), baja a los comercios poco conocidos y a los que no informan el tope, y nunca pone primero una promo con condición especial.
  `candidatasSemana()` suma a la portada lo mejor de cada banco (~6 KB comprimidos), así no espera la lista completa. Conoce los feriados nacionales, sin los días puente.
- **Búsqueda:** la lista completa se baja y se busca en un Web Worker (`src/buscador-web.js`), para no trabar la página.
  Van en `datos/portada.json` (~115 KB comprimido), así la página muestra ofertas sin esperar la lista completa.
- **Página de cada comercio** (`#comercio/mcdonalds`): junta todas sus promos vigentes por banco, para hoy, cada día de la semana y en cuotas.
  `public/nombres.js` reconoce el mismo comercio escrito distinto (y separa los parecidos), `src/comercio.js` arma los datos y `public/comercio.js` los dibuja.
- **Logos:** los publican los bancos y billeteras junto con cada promo (`meta.logo`: MODO y los bancos de su plataforma, Naranja X,
  Personal Pay y Santander). `src/logos.js` baja hasta 900 por prioridad, los guarda en la rama `datos` y los sirve nuestra web, así no se
  mandan datos de quien entra a otros sitios. Son marcas de sus dueños: si alguno pide sacar el suyo, se quita de ahí.
- **Tapas e íconos:** `public/marcas.js`. Si un comercio no tiene logo, las marcas conocidas se escriben con sus colores y el resto lleva
  el ícono de su rubro (dibujos propios). Para sumar una marca: una línea en `MARCAS`.
- **Guardadas:** quedan solo en el dispositivo (`localStorage`).

## Topes y reintegros

- **Qué dice la promo:** al armar la web, `public/topes.js` lee la letra chica entera y le suma a cada promo con porcentaje si el tope existe
  (`avisoTope`: `sin` = dice que no tiene, `no` = no lo informa, `letra` = lo nombra pero no se pudo leer), cada cuánto se renueva, si se comparte
  (`topeCompartido`), si es reintegro o descuento al pagar (`cobro`) y en cuántos días llega (`plazo`). "Sin tope" se dice solo si la promo lo dice.
- **Cuánto queda:** sale de lo anotado con "La usé", en hora argentina y con semanas de lunes a domingo. Si el banco no aclara cada cuánto se renueva,
  se cuenta por mes y se avisa. Cada compra guarda lo que decía la promo, así sigue andando cuando vence.
- **Reintegros:** pasados 30 días (o el plazo de la promo) la app pregunta si llegó la plata. "Todavía no" vuelve a preguntar en una semana.

## Ofertas de Telegram

La pestaña **Ofertas** junta las de canales **públicos** de Telegram (vista web `t.me/s/<canal>`, sin login):
`src/ofertas.js` lee los últimos 3 días y los guarda en `data/ofertas.json`. En la nube corre cada 3 horas.
Las fotos de cada post se bajan a `data/fotos/`, se sirven desde nuestra web y se borran cuando la oferta sale de la lista.

Los viajes sin foto propia muestran una foto ilustrativa del destino (`public/destinos/`), elegida por `public/destinos.js` según el título; si no se reconoce el lugar, queda el dibujo.
Son de Wikimedia Commons, de uso libre citando al autor: el autor, la licencia y el link están en `public/destinos-creditos.js` y se ven al abrir la oferta.
Para sumar un canal: agregarlo a `CANALES` en `src/ofertas.js`. Los grupos privados no se pueden leer así.

## Privacidad y seguridad

- **"Mi perfil"** (bancos, días de compra y de cobro) queda en `localStorage` del dispositivo.
- **Cuenta opcional con Google** (Firebase, plan gratis): si entrás, el perfil se guarda también en Firestore para tenerlo en otros dispositivos. Firebase guarda además el nombre, mail y foto de la cuenta de Google. Con "Borrar mi cuenta" se elimina todo.
- **`firestore.rules`:** cada persona accede solo a su perfil, y solo entran códigos de banco y números de día. Si se cambia el archivo hay que publicarlo en la consola de Firebase.
- **Clave web de Firebase**: no está en el repo (secreto `FIREBASE_CONFIG`; en la PC, `firebase.local.json`), pero viaja al navegador por diseño y está limitada en Google Cloud a los dominios de la app. Para eso la web manda su dominio (`referrer: strict-origin`): con `no-referrer` el login deja de andar. En `localhost` el login no funciona.
- **Mi zona y mis gustos:** solo en `localStorage` (`promos.miZona`, `promos.misGustos`); no van a la cuenta. Si alguien escribe su dirección se guarda solo el barrio, y del GPS un punto redondeado a ~1 km. El barrio se busca en el dispositivo, y los locales se bajan todos juntos (`datos/cercanos.json`), así ni nosotros ni GitHub sabemos la zona.
- **Montos de "Mi semana"**: cuánto pensás gastar en cada compra queda solo en `localStorage` (`promos.montos`); no va a la cuenta.
- **Tus tarjetas** (`public/tarjetas.js`): qué tenés de cada banco (crédito o débito, marca, segmento), dónde cobrás y si sos jubilado. Opcional y solo en `localStorage` (`promos.misTarjetas`); no va a la cuenta y `firestore.rules` tampoco lo dejaría entrar.
- **Historial de compras** (`public/historial.js`): vive solo en `localStorage` (`promos.compras`). No se sincroniza con la cuenta y `firestore.rules` tampoco lo dejaría entrar.
- **Avisos al celular** (opcionales, sin activar todavía): qué se guarda, cuándo se borra y los pasos para activarlos están en [AVISOS.md](AVISOS.md).
- **Nunca se piden** números de tarjeta, claves ni cuánto cobrás.
- **CSP:** solo se ejecuta el código del sitio y el SDK de Firebase, que se carga recién al abrir "Cuenta" en el perfil (o si ya habías entrado). No hay analytics.
- **Links externos:** solo `http(s)`, sin avisarle al destino de dónde venís.
- **Ofertas de Telegram:** antes de guardar se sacan mails, teléfonos y usuarios que aparezcan en el texto.
- **API local:** solo lectura y sin CORS, así otra web abierta en el navegador no puede leerla.
- **GitHub Actions:** acciones fijadas por SHA y sin el token en el checkout.

## Usarla como app (PC y celu)

- **En la PC:** abrí http://localhost:4321 en Chrome o Edge y tocá "Instalar app" en la barra de direcciones.
  Queda con ícono propio, en su ventana, y abre aunque no haya internet (muestra lo último visto).
- **En el celu (misma wifi):** corré `npm run start:red` en vez de `npm start`. Muestra la dirección
  (http://192.168.x.x:4321); abrila en el celu y usá "Agregar a pantalla de inicio".
  Windows puede preguntar si permite el acceso en la red privada: aceptá solo "Redes privadas".
- Para usarla fuera de casa hay que publicarla en un hosting gratis (ver PLAN.md).

## Asistente

El botón "Preguntame" abre un chat que entiende preguntas como "quiero comer un mac", "súper para el
sábado si gasto 50 mil" o "¿qué locales hay en Belgrano?". No es un modelo de IA: es un programa
(`src/asistente.js`) que corre en el navegador, así que no hay clave, ni costo, ni se manda lo que se
escribe. El link al banco aparece solo si lo piden o si no hay otra forma de saber los locales.

Los locales adheridos los publican Galicia (por marca) y Banco Ciudad (por promo). Los lee
`src/locales.js`, de a 400 marcas por día, y las repasa cada 30 días.

Para probarlo con charlas enteras y los datos publicados: `node scripts/charlar.mjs < charlas.json`, con
`[{ "bancos": ["galicia"], "mensajes": ["quiero un mac", "¿y mañana?"] }]`. Devuelve cada respuesta en JSON.

## Qué tarjeta pide cada promo

`tarjetaQuePide()` (`src/tarjetas.js`) lo saca de `medios` al armar la web y `comoLoTengo()` lo compara con "Tus tarjetas". Ante la duda no se
esconde nada: solo es "no" si el banco lo dice y la persona cargó lo contrario. Medido en diciembre de 2026: crédito/débito es confiable en casi todos
los bancos; la **marca** no lo es en Santander, Supervielle, Patagonia, Brubank y Provincia (sale de buscarla en los legales), así que ahí vale solo si
el texto de la promo la confirma. Los segmentos que se pueden elegir están en `ENTIDADES` (`src/modelo.js`).

## API (para Mandarin u otros)

```
GET /api/consulta?q=mcdonalds&bancos=galicia,bbva
→ { "texto": "Hoy miércoles tenés 2 promos: …", "resultados": [...] }

GET /api/promos?q=coto&bancos=galicia&fecha=2026-12-26&rubro=supermercados&hoy=1&mios=1&limite=50
GET /api/catalogos   → bancos, rubros y estado de cada fuente
```

## Estructura

```
src/
  fuentes/<banco>.js            un lector por banco → promos normalizadas
  fuentes/index.js              registro de lectores
  modelo.js                     modelo de Promo, bancos/billeteras, rubros
  sincronizar.js                agrega / corrige / borra
  actualizar.js                 corre las fuentes y guarda data/promos.json
  consulta.js                   buscador (tolera "macdonalds"), hoy/otro día, lo tengo
  tarjetas.js                   qué tarjeta pide cada promo y si va con las tuyas
  asistente.js                  contesta el chat (corre en el navegador)
  locales.js                    locales adheridos que publican los bancos
  server.js                     web + API
public/                         la web (HTML/CSS/JS sin frameworks)
test/                           npm test
```

Para sumar un banco: crear `src/fuentes/<banco>.js` con `leer()` que devuelva
`{ promos, completa }`, registrarlo en `src/fuentes/index.js` y, si es una entidad nueva,
agregarla en `ENTIDADES` de `src/modelo.js`. Ver [PLAN.md](PLAN.md).
