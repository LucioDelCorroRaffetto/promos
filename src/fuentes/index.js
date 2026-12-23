// Registro de lectores: para sumar un banco, crear src/fuentes/<id>.js y agregarlo acá.
import * as bbva from './bbva.js';
import * as galicia from './galicia.js';
import * as santander from './santander.js';
import * as provincia from './provincia.js';
import * as nacion from './nacion.js';

export const FUENTES = { bbva, galicia, santander, provincia, nacion };
