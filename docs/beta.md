# La web publicada

Una web para varios productores, siempre encendida. Cuesta 0 € y se actualiza sola al unir cambios en `main`, si las pruebas salen bien. La usan clientes reales: el plan está en [primera-beta.md](primera-beta.md).

| Pieza | Dónde | Cuenta |
|---|---|---|
| Web | Render, plan gratuito, Fráncfort | La secundaria |
| Datos | Supabase, plan gratuito, Fráncfort | La secundaria |
| Emails y permisos | Google Cloud | La secundaria |
| Código y copias cifradas | GitHub: código público, copias en un repositorio privado | La personal |

Ni Render ni Supabase deberían pedir una tarjeta. Si lo hacen, para ahí.

## El día a día

- **Enviar una invitación o un traspaso:** por WhatsApp o email. Desde el navegador de Instagram, Google no deja entrar.
- **Invitar a un productor:** en `/admin`, con la cuenta de `EMAIL_ADMIN`. El enlace dura 30 días, vale una vez y solo se enseña al crearlo.
- **Traspasar un estudio a su dueño:** en `/admin`, despliega **Traspasar a otra persona** en ese estudio y envíale el enlace. Entra con su Google, acepta y se lo queda. Después conecta su calendario.
- **Publicar un cambio:** abrir un pull request y, con las pruebas en verde, unirlo a `main`. GitHub las vuelve a pasar y, si salen bien, Render lo publica. Entre todo, unos 20 minutos. Los pasos, en [CONTRIBUTING.md](../CONTRIBUTING.md).
- **Publicar con urgencia:** en Render, **Manual Deploy > Deploy latest commit**. No espera a las pruebas.
- **Volver atrás:** en Render, **Events > Rollback**. Si el cambio tocaba los datos, además hay que recuperar la copia. Con los servicios de cada sesión (migración `0007`) no hace falta: la versión anterior funciona, pero enseña repetidos los servicios en los estudios con varias sesiones. Se arregla en el **SQL Editor** de Supabase, dejando solo los de la primera sesión: `delete from extras e using tipos_sesion t where t.id = e.tipo_sesion_id and exists (select 1 from tipos_sesion p where p.estudio_id = t.estudio_id and p.activo and (p.orden, p.id) < (t.orden, t.id));`. Al volver a publicar la versión nueva, cada productor tiene que repasar sus servicios.
- **Cuánto queda del plan gratuito:**

| Límite | Dónde mirarlo | Qué pasa al llegar |
|---|---|---|
| 500 emails al día | `/admin`. Te llega un aviso a los 400 | A los 450 nadie puede pedir hora hasta que baje. Las confirmaciones siguen saliendo |
| 5 GB de salida al mes, unas 9.000 visitas nuevas | Render, **Billing** | Render apaga la web hasta el mes siguiente |
| 500 MB de datos | Supabase, **Usage** | Con 50 estudios y 2.000 reservas ocupa 11 MB |
| 100 personas sin verificar | Google, **Público** | Nadie nuevo puede conectar. Se quita con la verificación: [cambio.md](cambio.md) |

## Copias de seguridad

El plan gratuito de Supabase no hace copias. GitHub hace una cada 6 horas, cifrada, y la guarda 30 días. Para activarlo, una sola vez:

1. Crea las claves:

   ```powershell
   pnpm claves-copia
   ```

   Enseña la pública y deja la privada en `.datos/clave-privada-copias.txt`. **Guárdala en tu gestor de contraseñas y borra el archivo.** Sin ella, las copias no se pueden abrir.
2. En GitHub, abre el repositorio **privado** `dpstudio-copias` (no `DPStudio`, que es público) y ve a **Settings > Secrets and variables > Actions**. Con **New repository secret**, añade:
   - `COPIA_CLAVE_PUBLICA`: la pública.
   - `DATABASE_URL`: la misma que en Render.
   - `CLAVE_DPSTUDIO`: la parte privada de una clave de despliegue **de solo lectura** de `DPStudio` (**Settings > Deploy keys**). La tarea la usa para descargar el código.
3. En `dpstudio-copias`, **Actions > Copia de seguridad**, pulsa **Run workflow**. Debe acabar en verde. La tarea descarga el código de `main` de `DPStudio` y guarda la copia allí, en privado. Si alguna falla, GitHub te escribe.

Además, haz una a mano antes de cada cambio que toque los datos. Esta no va cifrada: se queda en tu equipo, en `.datos/copias`.

```powershell
pnpm copia
```

### Recuperar una copia

1. En Supabase, crea un proyecto nuevo y vacío. En el plan gratuito caben dos.
2. Si la copia es de GitHub, descárgala en `dpstudio-copias`, **Actions > Copia de seguridad**, abriendo la que quieras, y descomprímela.
3. En `.env.local`, pon la dirección del proyecto nuevo en `DATABASE_RESTAURAR`. Si la copia acaba en `.copia`, pon también tu clave privada en `COPIA_CLAVE_PRIVADA`.
4. Ejecuta, con el nombre de la copia:

   ```powershell
   pnpm restaurar .datos/copias/ARCHIVO
   ```

5. Pon esa dirección en `DATABASE_URL`, en Render, y en los secretos de `dpstudio-copias`. Borra de `.env.local` las dos variables del paso 3.

Nunca escribe encima de nada: si la base de datos no está vacía, se niega.

### Ensayar la recuperación

Una copia que no se ha abierto nunca no es una copia. Con Docker abierto, en tu equipo y sin tocar la web:

1. Crea una base de datos vacía:

   ```powershell
   docker run --rm -d --name ensayo -e POSTGRES_HOST_AUTH_METHOD=trust -p 127.0.0.1:55433:5432 postgres:17-alpine
   ```

2. Descarga la última copia de `dpstudio-copias`, **Actions > Copia de seguridad**, y descomprímela en `.datos/copias`.
3. En `.env.local`, pon `DATABASE_RESTAURAR=postgres://postgres@127.0.0.1:55433/postgres` y tu clave en `COPIA_CLAVE_PRIVADA`.
4. Ejecuta `pnpm restaurar .datos/copias/ARCHIVO`. Debe enseñar cuántas filas hay de cada cosa.
5. Borra la clave, la dirección y la copia, y ejecuta `docker stop ensayo`: la base de datos desaparece.

## Emails en su propio proyecto

Hace falta antes de pedir la verificación a Google. Mientras, salen del mismo proyecto que el calendario.

1. En [Google Cloud](https://console.cloud.google.com), con la cuenta que envía, crea un proyecto nuevo, por ejemplo «DPStudio emails».
2. Habilita **Gmail API**.
3. Configura la pantalla de permiso como **Externo**. En **Acceso a los datos**, añade `https://www.googleapis.com/auth/gmail.send`. En **Público**, pulsa **Publicar app**. Solo la usarás tú, así que no hay que verificarla.
4. En **Clientes**, crea uno de tipo **Aplicación web** con esta dirección de vuelta: `http://localhost:3000/panel/calendario/vuelta`.
5. Pon sus valores en `.env.local`, en `GMAIL_CLIENT_ID` y `GMAIL_CLIENT_SECRET`, y ejecuta una cada vez:

   ```powershell
   pnpm permiso-correo
   ```

   ```powershell
   pnpm permiso-correo --probar
   ```

6. Copia a Render `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` y el `GMAIL_PERMISO` nuevo, los tres a la vez.

## Beats desde Google Drive

Cada productor puede poner en **Ajustes** su carpeta de beats de Drive, compartida con «Cualquier persona con el enlace». Sus clientes los escuchan en `/<su-estudio>/beats`. La web lee la carpeta cada 10 minutos, así que lo que suba o borre aparece solo.

Para leer las carpetas hace falta una clave de API. Sin ella, el campo no sale en Ajustes y no hay pestaña.

1. En [Google Cloud](https://console.cloud.google.com), con la cuenta secundaria y en el proyecto de la web, habilita **Google Drive API**.
2. En **Credenciales**, crea una **Clave de API** y restríngela:
   - **Restricciones de API:** solo **Google Drive API**.
   - **Restricciones de aplicaciones:** **Sitios web**, con `https://dpstudio.onrender.com/*` y `http://localhost:3000/*`.
3. Ponla en `GOOGLE_API_KEY`: en `.env.local` y en Render.

**El navegador del cliente ve la clave**, porque con ella escucha los beats directamente desde Google, sin gastar el tráfico de la web. Con las restricciones de arriba, solo sirve para leer archivos públicos de Drive desde esta web. Si Google no deja escuchar desde un navegador, la web hace de puente y el audio pasa por ella, solo con archivos de la carpeta de ese estudio.

### Descargas

Con **Permitir descargas** en Ajustes, cada beat lleva un botón para bajarlo. Nace apagado.

- **El artista** da su nombre, Instagram y email, acepta las condiciones y confirma el email con un código. Ese navegador lo recuerda 30 días en ese estudio. Esos códigos tienen su propio límite y se cortan al llegar a 300 emails en el día, para que las reservas no se queden sin los suyos.
- **El productor** ve en **Panel > Descargas** quién, qué y cuándo, y recibe un resumen a las 20:00 los días que haya.
- **El archivo baja de Google**, no de la web: no gasta los 5 GB de Render.
- **Dentro de Instagram** no se pueden guardar archivos, así que el botón explica cómo abrir la página en Safari o Chrome.

**Lo que no hace:** la carpeta sigue siendo pública, y quien tenga su enlace puede bajar un beat sin que quede apuntado. Y se apunta que se pidió la descarga, no que terminara: si Google se niega a darla, el artista ve la página de error de Google y la descarga queda apuntada.

## Montarla desde cero

**Supabase**
1. Crea un proyecto en **Central EU (Frankfurt)**. Genera la contraseña y guárdala en un gestor de contraseñas.
2. En **Project Settings > Data API**, desactívala. La web no la usa, y así nadie puede leer los datos por ahí.
3. Pulsa **Connect** y copia la dirección de **Session pooler**, la del puerto `5432`. Cambia `[YOUR-PASSWORD]` por la contraseña. Si lleva símbolos raros, genera otra solo con letras y números.

**Render**
1. Entra en **New > Blueprint** y conecta GitHub dando permiso solo al repositorio `DPStudio`.
2. Rellena las variables que pide `render.yaml`. Si falta una necesaria, la web no arranca y dice cuál.
3. Espera a que ponga **Live** y abre `https://TU-DIRECCION/api/salud`. Debe empezar por `{"ok":true`.

**Google:** los pasos de [conectar-google-calendar.md](conectar-google-calendar.md), con la dirección publicada en vez de `localhost`.

**Que no se duerma.** Render apaga las webs gratuitas a los 15 minutos sin visitas. En Supabase, abre **SQL Editor** y ejecuta:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'despertar-web',
  '*/10 * * * *',
  $$select net.http_get('https://TU-DIRECCION/api/salud', timeout_milliseconds := 60000)$$
);
```

Render da 750 horas al mes entre todas tus webs gratuitas, y esta gasta unas 744. **No montes otra en la misma cuenta.**

## Si algo no va

| Qué pasa | Qué mirar |
|---|---|
| GitHub te escribe que «Vigilar la web» ha fallado | Abre la ejecución: dice qué pasa y qué hacer. Mira la web cada 2 horas |
| He subido un cambio y no se publica | En GitHub, **Actions > Pruebas**. Si está en rojo, el cambio tiene un fallo y la web sigue con la versión anterior |
| Tarda un minuto en abrir | Se había dormido. Revisa el aviso de «Que no se duerma» |
| La pestaña de beats dice que no se pueden cargar | En Render, **Logs**. Comprueba que `GOOGLE_API_KEY` está y que la carpeta sigue compartida con «Cualquier persona con el enlace» |
| Un beat no se descarga | Ábrelo desde la carpeta de Drive. Si allí tampoco baja, Google lo ha limitado por exceso de descargas: suele pasarse en un día |
| No llegan los emails | En Render, **Logs**. Si pone que Google ha dejado de aceptar el permiso, repite `pnpm permiso-correo` y copia el `GMAIL_PERMISO` nuevo en Render |
| «Ahora mismo no se pueden pedir sesiones» | En los Ajustes de ese estudio, **Puesta en marcha** dice qué falta |
| «Falta el calendario "Sesiones"» | Lo ha borrado. Se crea otro solo en unos minutos |
| `redirect_uri_mismatch` | Falta una dirección de vuelta en Google, o no coincide letra por letra |
| No arranca: «Faltan variables en el servidor» | Esas variables están vacías en Render, en **Environment** |
| Supabase avisa de que va a pausar el proyecto | El aviso de «Que no se duerma» ha dejado de funcionar |
