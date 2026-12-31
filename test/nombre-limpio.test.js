import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nombreLimpio } from '../src/texto.js';

test('los nombres de comercio salen sin códigos de página web', () => {
  const casos = { 'L&#39;Artisan': "L'Artisan", 'Mimo &amp; Co': 'Mimo & Co', 'Libreria V&#43;b': 'Libreria V+b', 'Camari&amp;amp;as S. A.': 'Camariñas S. A.', 'Pizzeria las Le#amp#amp#as': 'Pizzeria las Leñas', 'M &amp;amp; M Computacion': 'M & M Computacion', 'Artesanias &amp;amp;orquinco': 'Artesanias ñorquinco', 'Cool #amp# Art': 'Cool & Art', 'by&#160;Sheraton&#160;G': 'by Sheraton G', 'x &#60;script&#62;': 'x script', 'Cara # Cruz': 'Cara # Cruz', Coto: 'Coto' };
  for (const [a, b] of Object.entries(casos)) assert.equal(nombreLimpio(a), b);
});
