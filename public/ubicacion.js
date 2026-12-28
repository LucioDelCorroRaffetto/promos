// Pide la ubicación al navegador, una vez y solo cuando la persona toca el botón.
const pedir = (op) => new Promise((ok, mal) => navigator.geolocation.getCurrentPosition(ok, mal, op));
const MENSAJES = {
  bloqueada: 'Tu navegador tiene bloqueada la ubicación para esta página. Podés habilitarla en los permisos del sitio, o escribir tu barrio.',
  sin: 'No pude obtener tu ubicación. Fijate que esté prendida en tu dispositivo, o escribí tu barrio.',
  imprecisa: 'Tu dispositivo me dio una ubicación muy imprecisa (pasa seguido en las computadoras). Escribí tu barrio y sale mejor.',
  afuera: 'La ubicación que me dio tu dispositivo está fuera de Argentina. Escribí tu barrio o localidad.',
};
const falla = (motivo) => Object.assign(new Error(MENSAJES[motivo]), { motivo });

/** { lat, lon } o un error con el mensaje para mostrar. */
export async function pedirUbicacion() {
  if (!navigator.geolocation) throw falla('sin');
  let r;
  try { r = await pedir({ enableHighAccuracy: true, timeout: 8000, maximumAge: 120_000 }); }
  catch (e) {
    if (e.code === 1) throw falla('bloqueada');
    // Bajo techo el GPS suele no llegar: se prueba con wifi y antenas.
    try { r = await pedir({ enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 }); }
    catch (e2) { throw falla(e2.code === 1 ? 'bloqueada' : 'sin'); }
  }
  const { latitude: lat, longitude: lon, accuracy } = r.coords;
  if (accuracy > 5000) throw falla('imprecisa');
  if (!(lat > -55.2 && lat < -21.7 && lon > -73.6 && lon < -53.6)) throw falla('afuera');
  return { lat, lon };
}
