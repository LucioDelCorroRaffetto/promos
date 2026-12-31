# Avisos al celular

Un aviso por día, como mucho, con las promos que le sirven a cada persona y, si quiere, primero las de sus comercios y rubros.
Son opcionales. **Estado:** activos desde el 31/12/2026 (variable `AVISOS` en `si`). Salen en las corridas programadas; para frenar todo, borrar esa variable. Si GitHub se atrasa: `gh workflow run actualizar.yml -f solo_publicar=true -f avisar=true` (respeta el horario y el máximo de uno por día).

## Cómo funciona

1. En "Mi perfil" → "Cuenta", con la sesión de Google abierta, la persona los prende y el navegador le pide permiso.
2. Se guarda `avisos/{su cuenta}` en Firestore: hasta 5 dispositivos (la dirección y las claves que da el navegador), qué eligió y qué
   se le avisó en los últimos 6 días. Los bancos se leen de su perfil al mandar, así que siempre valen los de ahora.
3. Después de publicar la web, GitHub Actions corre `src/avisos/enviar.js`: elige las promos, anota "hoy ya está" y manda.

- **Horario:** sale en la primera corrida entre las 8 y las 21. GitHub se atrasa, así que nunca se promete una hora.
- **No se repite:** una sola vez por día aunque la corrida se ejecute dos veces, y la misma promo no vuelve por 6 días. Si no hay nada nuevo, no se manda.
  Si la corrida se corta justo después de anotar, esa persona se queda sin aviso ese día: se prefirió eso a mandar dos.
- **Se borra** al apagarlos, al cerrar sesión (ese dispositivo), al vaciar el perfil o borrar la cuenta (todos), y si el envío contesta que ya no existe.
- **iPhone:** solo con la app agregada a la pantalla de inicio (iOS 16.4 o más), y entrando con la cuenta desde ahí.

## Por qué Web Push y no Firebase Cloud Messaging

| | Web Push con claves VAPID (elegido) | Firebase Cloud Messaging |
|---|---|---|
| Costo | Gratis, sin tarjeta | Gratis, sin tarjeta |
| Código de terceros | Ninguno: usa lo que trae el navegador y Node | Suma otro SDK de Google a la página y al service worker |
| Quién ve el aviso | Va cifrado hasta el dispositivo | Pasa por Firebase, que arma el envío |
| Datos | Solo en nuestro Firestore | Además, un identificador por dispositivo en Firebase |

En Chrome el reparto lo hace Google en los dos casos.

**Acceso a Firestore sin clave guardada:** GitHub certifica qué repo y rama está corriendo, y Google lo cambia por un permiso de una hora
(Workload Identity Federation). Así no hay una clave de Firestore que se pueda filtrar.
Ese permiso alcanza a toda la base, también a los perfiles: Firestore no deja limitarlo a una colección.

## Pasos para activarlos (los hace Lucio, en este orden)

Hechos todos (30 y 31/12/2026). Ninguna clave se pega en un chat.

**1. Publicar las reglas. Hecho el 30/12/2026:** `firestore.rules` ya incluye `/avisos` y es lo que está publicado en la consola de Firebase.
La colección `avisos` se crea sola cuando alguien los prende.

**2. Permitir que GitHub lea y actualice los avisos. Hecho el 31/12/2026** desde los formularios de la consola (IAM → Federación de identidades, Roles e IAM), sin tarjeta.
Estos comandos hacen lo mismo, para rehacerlo. En [Cloud Shell](https://shell.cloud.google.com/?project=promos-a1038), con la cuenta dueña del proyecto.
Si en algún momento pide una tarjeta o activar la facturación, **parar ahí**: el 31/12/2026 no hizo falta.

```bash
P=promos-a1038
N=$(gcloud projects describe $P --format='value(projectNumber)')
gcloud services enable iam.googleapis.com sts.googleapis.com --project=$P
gcloud iam workload-identity-pools create github-avisos --project=$P --location=global --display-name="GitHub avisos"
gcloud iam workload-identity-pools providers create-oidc github --project=$P --location=global \
  --workload-identity-pool=github-avisos --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository_id=='1510232433' && assertion.ref=='refs/heads/main' && assertion.sub.endsWith(':ref:refs/heads/main')"
gcloud iam roles create avisosClub --project=$P --title="Avisos del Club" \
  --permissions=datastore.entities.get,datastore.entities.list,datastore.entities.update,datastore.entities.delete
gcloud projects add-iam-policy-binding $P --role=projects/$P/roles/avisosClub --condition=None \
  --member="principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github-avisos/attribute.repository_id/1510232433"
echo "projects/$N/locations/global/workloadIdentityPools/github-avisos/providers/github"
```

Vale solo para este repo (por número, no por nombre), la rama `main` y el trabajo `avisos`: el que lee los bancos queda afuera.
La última línea no es secreta: va en GitHub → Settings → Secrets and variables → Actions → **Variables** → `GCP_PROVEEDOR`.

**3. Crear las claves de los avisos. Hecho el 31/12/2026.** En la PC, con `gh` y la sesión iniciada. Guarda la privada como secreto de GitHub sin mostrarla, y la pública como variable:

```powershell
node scripts/claves-avisos.js --crear
```

**4. Simulacro.** Crear la variable `AVISOS` con el valor `simular` y correr Actions → "Actualizar promos y publicar" → Run workflow, con "Solo publicar".
Con la clave pública ya cargada, la opción aparece en el perfil de todos. Prenderla en un celular, correrlo de nuevo y mirar el log del trabajo `avisos`:
muestra solo cantidades y no manda nada.

**5. Mandar.** Cambiar `AVISOS` a `si`. Para frenar todo, borrar esa variable.

## Probar sin mandar nada

```powershell
node src/avisos/enviar.js --prueba
```

Muestra qué recibirían personas inventadas con las promos de `data/promos.json`. No se conecta a ningún lado.
