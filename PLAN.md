# Plan

## Decisiones (23/12/2026, con Lucio)

- **Plataforma:** web local (servidor Node + página). Anda en la PC y en el celu por wifi;
  Mandarin la consulta por HTTP. Más adelante, hosting gratis.
- **Público:** para Lucio primero, pensada para abrirla. "Mis bancos" vive en el navegador
  (localStorage), así cada persona tiene los suyos sin cuentas ni login.
- **Actualización:** script + tarea programada de Windows, gratis, sin IA ni API keys.

## Arquitectura

```
 páginas oficiales ──► fuentes/<banco>.js ──► sincronizar ──► data/promos.json
 (APIs públicas)        (normaliza)          (+ / ~ / −)          │
                                                                  ▼
                       web (public/)  ◄──  server.js  ──►  /api/consulta  ◄── Mandarin
```

Modelo de una promo: entidad (banco/billetera), comercio, rubro, título original, % de
descuento, cuotas sin interés, tope (monto + frecuencia), días (1 = lunes … 7 = domingo,
vacío = todos), desde/hasta, medios (crédito, débito, QR MODO, NFC, Visa…), condiciones, url
oficial, fuente, `verificadaEl`, `creadaEl` y una huella para detectar cambios.

## Hecho (MVP)

- [x] Lectores con datos reales de 38 fuentes (~54 mil promos), incluidos Coto, Día y Carrefour: los bancos grandes, 19 bancos y billeteras
      vía la plataforma de MODO, Brubank, Naranja X, Ualá, Prex y Personal Pay.
- [x] Sincronización: agrega nuevas, corrige cambiadas, borra vencidas y desaparecidas; si
      una fuente falla no borra nada.
- [x] Buscador tolerante a errores ("macdonalds" → McDonald's), filtro por rubro y fecha.
- [x] "Hoy sí / otro día" y "lo tenés / no lo tenés".
- [x] API `/api/consulta` con respuesta en una frase para Mandarin.
- [x] Script para la tarea programada diaria.

- Asistente de chat local, con locales adheridos de Galicia y Banco Ciudad. MODO queda afuera: su robots.txt no permite `/api/`.

## Próximos pasos (en orden sugerido)

1. **Más fuentes.** Brubank, Cuenta DNI comercios,
   y carga manual para lo que no tiene fuente (Mercado Pago, Binance, ICBC, Credicoop).
   Promos duplicadas: MODO y Macro comparten catálogo; unificar por comercio+banco.
2. **Tarjeta exacta, no solo banco.** Hoy "lo tenés" es por banco. Sumar tipo (crédito/débito),
   red (Visa/Master) y segmento (Black, Éminent…) en "Mis bancos" y filtrar con `medios`.
3. **Mejores rubros.** BBVA ya trae el rubro oficial; queda mejorar Santander ("Varios") y
   Provincia, y los comercios-campaña de Nación ("Felices Fiestas").
4. **Comercios unificados.** "Mc Donald's" vs "McDonald's" vs "Arcos Dorados" → tabla de alias
   para agrupar la misma marca entre bancos.
5. **Servicios y alquileres.** Promos de débito automático de servicios (luz, gas, celular),
   seguros y alquileres suelen estar en otra sección de cada banco: sumarlas como fuente aparte.
6. **Integración con Mandarin.** Que Mandarin le pegue a `GET /api/consulta?q=...&bancos=...`
   (con los bancos de Lucio configurados en Mandarin) y lea `texto`. Paso a hacer en el repo
   de Mandarin, no acá.
7. **Publicarla.** Hosting gratis sin tarjeta para la web + la actualización diaria (por ejemplo
   GitHub Actions que corre `npm run actualizar` y publica el JSON en GitHub Pages; elegir y
   confirmar el servicio cuando toque).
8. **Edición a mano.** Un `data/manuales.json` para promos que no salen de ninguna API
   (las que ves en un cartel o te llegan por mail), que la sincronización no pise.
