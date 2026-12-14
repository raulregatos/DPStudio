# La web publicada

Una web para varios productores, siempre encendida. Cuesta 0 € y se actualiza sola al subir cambios a `main`.

| Pieza | Dónde | Cuenta |
|---|---|---|
| Web | Render, plan gratuito, Fráncfort | La secundaria |
| Datos | Supabase, plan gratuito, Fráncfort | La secundaria |
| Emails y permisos | Google Cloud | La secundaria |
| Código y copias cifradas | GitHub, repositorio privado | La personal |

Ni Render ni Supabase deberían pedir una tarjeta. Si lo hacen, para ahí.

## El día a día

- **Enviar una invitación o un traspaso:** por WhatsApp o email. Desde el navegador de Instagram, Google no deja entrar.
- **Invitar a un productor:** en `/admin`, con la cuenta de `EMAIL_ADMIN`. El enlace dura 30 días, vale una vez y solo se enseña al crearlo.
- **Traspasar un estudio a su dueño:** en `/admin`, despliega **Traspasar a otra persona** en ese estudio y envíale el enlace. Entra con su Google, acepta y se lo queda. Después conecta su calendario.
- **Publicar un cambio:** subirlo a `main`. Render tarda unos minutos.
- **Volver atrás:** en Render, **Events > Rollback**. Si el cambio tocaba los datos, además hay que recuperar la copia.
- **Cuánto queda del plan gratuito:**

| Límite | Dónde mirarlo | Qué pasa al llegar |
|---|---|---|
| 500 emails al día | `/admin`. Te llega un aviso a los 400 | A los 450 nadie puede pedir hora hasta que baje. Las confirmaciones siguen saliendo |
| 5 GB de salida al mes, unas 9.000 visitas nuevas | Render, **Billing** | Render apaga la web hasta el mes siguiente |
| 500 MB de datos | Supabase, **Usage** | Con 50 estudios y 2.000 reservas ocupa 11 MB |
| 100 personas sin verificar | Google, **Público** | Nadie nuevo puede conectar. Se quita con la verificación: [cambio.md](cambio.md) |

## Copias de seguridad

El plan gratuito de Supabase no hace copias. GitHub hace una cada noche, cifrada, y la guarda 30 días. Para activarlo, una sola vez:

1. Crea las claves:

   ```powershell
   pnpm claves-copia
   ```

   Enseña la pública y deja la privada en `.datos/clave-privada-copias.txt`. **Guárdala en tu gestor de contraseñas y borra el archivo.** Sin ella, las copias no se pueden abrir.
2. En GitHub, abre el repositorio y ve a **Settings > Secrets and variables > Actions**. Con **New repository secret**, añade:
   - `COPIA_CLAVE_PUBLICA`: la pública.
   - `DATABASE_URL`: la misma que en Render.
3. En **Actions > Copia diaria**, pulsa **Run workflow**. Debe acabar en verde. Si no aparece, es que la tarea todavía no está en `main`. Si alguna noche falla, GitHub te escribe.

Además, haz una a mano antes de cada cambio que toque los datos. Esta no va cifrada: se queda en tu equipo, en `.datos/copias`.

```powershell
pnpm copia
```

### Recuperar una copia

1. En Supabase, crea un proyecto nuevo y vacío. En el plan gratuito caben dos.
2. Si la copia es de GitHub, descárgala en **Actions > Copia diaria**, abriendo el día que quieras, y descomprímela.
3. En `.env.local`, pon la dirección del proyecto nuevo en `DATABASE_RESTAURAR`. Si la copia acaba en `.copia`, pon también tu clave privada en `COPIA_CLAVE_PRIVADA`.
4. Ejecuta, con el nombre de la copia:

   ```powershell
   pnpm restaurar .datos/copias/ARCHIVO
   ```

5. Pon esa dirección en `DATABASE_URL`, en Render, y en los secretos de GitHub. Borra de `.env.local` las dos variables del paso 3.

Nunca escribe encima de nada: si la base de datos no está vacía, se niega.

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

## Montarla desde cero

**Supabase**
1. Crea un proyecto en **Central EU (Frankfurt)**. Genera la contraseña y guárdala en un gestor de contraseñas.
2. En **Project Settings > Data API**, desactívala. La web no la usa, y así nadie puede leer los datos por ahí.
3. Pulsa **Connect** y copia la dirección de **Session pooler**, la del puerto `5432`. Cambia `[YOUR-PASSWORD]` por la contraseña. Si lleva símbolos raros, genera otra solo con letras y números.

**Render**
1. Entra en **New > Blueprint** y conecta GitHub dando permiso solo al repositorio `DPStudio`.
2. Rellena las variables que pide `render.yaml`. Si falta una necesaria, la web no arranca y dice cuál.
3. Espera a que ponga **Live** y abre `https://TU-DIRECCION/api/salud`. Debe decir `{"ok":true}`.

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
| Tarda un minuto en abrir | Se había dormido. Revisa el aviso de «Que no se duerma» |
| No llegan los emails | En Render, **Logs**. Si pone que Google ha dejado de aceptar el permiso, repite `pnpm permiso-correo` y copia el `GMAIL_PERMISO` nuevo en Render |
| «Ahora mismo no se pueden pedir sesiones» | En los Ajustes de ese estudio, **Puesta en marcha** dice qué falta |
| «Falta el calendario "Sesiones"» | Lo ha borrado. Se crea otro solo en unos minutos |
| `redirect_uri_mismatch` | Falta una dirección de vuelta en Google, o no coincide letra por letra |
| No arranca: «Faltan variables en el servidor» | Esas variables están vacías en Render, en **Environment** |
| Supabase avisa de que va a pausar el proyecto | El aviso de «Que no se duerma» ha dejado de funcionar |
