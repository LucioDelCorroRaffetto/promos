// Registro de lectores: para sumar un banco, crear src/fuentes/<id>.js y agregarlo acá.
import * as bbva from './bbva.js';
import * as galicia from './galicia.js';
import * as santander from './santander.js';
import * as provincia from './provincia.js';
import * as nacion from './nacion.js';
import * as macro from './macro.js';
import * as supervielle from './supervielle.js';
import * as ciudad from './ciudad.js';
import * as comafi from './comafi.js';
import * as patagonia from './patagonia.js';
import * as modo from './modo.js';
import * as naranjax from './naranjax.js';
import * as uala from './uala.js';
import * as prex from './prex.js';
import * as personalpay from './personalpay.js';
import * as brubank from './brubank.js';
import * as coto from './coto.js';
import * as dia from './dia.js';
import * as carrefour from './carrefour.js';
import * as clarin365 from './clarin365.js';
import * as clublanacion from './clublanacion.js';
import * as clublavoz from './clublavoz.js';
import * as clublagaceta from './clublagaceta.js';
import * as clubeldia from './clubeldia.js';
import { LECTORES as PLAYDIGITAL } from './playdigital.js';

export const FUENTES = { bbva, galicia, santander, provincia, nacion, macro, supervielle, ciudad, comafi, patagonia, modo, naranjax, uala, prex, personalpay, brubank, coto, dia, carrefour, ...PLAYDIGITAL, clublavoz, clubeldia };

// Programados pero apagados hasta tener un permiso claro: los términos de esos diarios prohíben republicar su contenido
// y no aclaran qué pasa con el catálogo del club (ver README). Para prenderlos, pasarlos a FUENTES.
export const EN_PAUSA = { clarin365, clublanacion, clublagaceta };
