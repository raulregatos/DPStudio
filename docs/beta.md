# Publicar la beta

Una web encendida siempre, para el productor y gente de confianza. Cuesta 0 € y se actualiza sola al subir cambios a `main`.

| Pieza | Dónde | Cuenta |
|---|---|---|
| Web | Render, plan gratuito, Fráncfort | La secundaria |
| Reservas | Supabase, plan gratuito, Fráncfort | La secundaria |
| Emails y permisos | Google Cloud | La secundaria |
| Código | GitHub, repositorio privado | La personal |

Ni Render ni Supabase deberían pedir una tarjeta. Si lo hacen, para ahí.

## 1. Supabase

1. Crea un proyecto en la región **Central EU (Frankfurt)**. Genera la contraseña de la base de datos y guárdala en un gestor de contraseñas.
2. En **Project Settings > Data API**, desactívala. La web no la usa, y así nadie puede leer las reservas por ahí.
3. Pulsa **Connect** y copia la dirección de **Session pooler**, la del puerto `5432`. Cambia `[YOUR-PASSWORD]` por la contraseña. Si lleva símbolos raros, genera otra solo con letras y números.

## 2. Render

1. Entra en **New > Blueprint** y conecta GitHub dando permiso solo al repositorio `DPStudio`.
2. Render lee `render.yaml` y pide estos valores:

| Variable | Qué poner |
|---|---|
| `DATABASE_URL` | La dirección del paso anterior |
| `EMAIL_PRODUCTOR` | El email con el que se entra al panel. Solo cuenta la primera vez: después se cambia en Ajustes |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GMAIL_USUARIO`, `GMAIL_PERMISO` | Los mismos de tu `.env.local` |

3. Espera a que ponga **Live** y abre `https://TU-DIRECCION/api/salud`. Debe decir `{"ok":true}`.

## 3. Google

En **Clientes**, añade esta dirección de vuelta sin borrar la de `localhost`:

```
https://TU-DIRECCION/panel/calendario/vuelta
```

En **Información de marca** pon la página principal (`https://TU-DIRECCION`) y la de privacidad (`https://TU-DIRECCION/privacidad`). Después, en **Público**, pulsa **Publicar app**. Mientras siga en «Prueba», los permisos del calendario y de los emails caducan a los 7 días.

## 4. Que no se duerma

Render apaga las webs gratuitas a los 15 minutos sin visitas. En Supabase, abre **SQL Editor** y ejecuta:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'despertar-web',
  '*/10 * * * *',
  $$select net.http_get('https://TU-DIRECCION/api/salud', timeout_milliseconds := 60000)$$
);
```

## 5. Panel

Entra en `https://TU-DIRECCION/panel` con el email del productor y abre Ajustes. Arriba, **Puesta en marcha** dice qué falta: calendario, sesiones, días, nombre, Instagram y dirección. **Hasta completarla, nadie puede pedir hora.**

## Para el productor

- Tu página para clientes es `https://TU-DIRECCION`. Pásala solo a gente de confianza.
- Cuando alguien pida una sesión te llega un email. Puedes responder desde ahí o en `/panel`, que enseña tu calendario y la lista juntos.
- Lo que apuntes en tu Google Calendar como «Ocupado» quita ese hueco. Para cerrar un día entero, cambia el evento de «Disponible» a «Ocupado».
- No pidas señales de dinero durante la prueba.
- Apunta lo que eches en falta, lo que te sobre y lo que no entiendas.

## Otro productor

Para probar con un segundo productor se monta otra copia: mismo código, otra dirección, otra base de datos y su propio calendario. Empieza en blanco y los datos de uno y otro nunca se mezclan. Cada subida a `main` actualiza las dos.

| Servicio | ¿Cabe otro gratis? |
|---|---|
| Supabase | Sí. Son dos proyectos como mucho, así que este es el último |
| Google | Sí. Admite 100 personas en total sin verificar |
| Gmail que envía | Sí. Comparten la cuenta, y cada email lleva el nombre de su estudio |
| **Render** | **No.** Da 750 horas al mes entre todas las webs, y una siempre despierta gasta 744. Si se acaban, apaga las dos hasta el mes siguiente |

Por eso la segunda copia va en el plan de pago más pequeño de Render, unos 7 $ al mes, que se cancela al terminar.

1. **Supabase:** repite el paso 1 con un proyecto nuevo.
2. **Render:** **New > Web Service**, mismo repositorio, región de Fráncfort y plan de pago. Copia las órdenes de `render.yaml`, la ruta `/api/salud` y todas las variables. Solo cambian `DATABASE_URL` y `EMAIL_PRODUCTOR`.
3. **Google:** añade su dirección de vuelta, como en el paso 3, sin borrar las demás.
4. **Que no se duerma:** no hace falta, en el plan de pago está siempre encendida. Supabase tampoco se pausa, porque la web la usa a diario.
5. **Panel:** lo rellena el propio productor con la Puesta en marcha. Apunta dónde se atasca.

Con más de dos productores, este método no compensa. El plan para eso está en [lanzamiento.md](lanzamiento.md).

## El día a día

- **Publicar un cambio:** subirlo a `main`. Render tarda unos minutos.
- **Volver atrás:** en Render, **Events > Rollback**.
- **Copia de los datos:** pon `DATABASE_URL` en `.env.local` y ejecuta `pnpm copia`. El plan gratuito no hace copias: haz una por semana y antes de cada cambio que afecte a los datos. `pnpm dev` no usa esa dirección.
- **Terminar la beta:** borra el servicio en Render y el proyecto en Supabase.

## Si algo no va

| Qué pasa | Qué mirar |
|---|---|
| Tarda un minuto en abrir | Se había dormido. Revisa el paso 4 |
| No llegan los emails | En Render, **Logs**. Si pone que Google ha dejado de aceptar el permiso, repite `pnpm permiso-correo` y copia el `GMAIL_PERMISO` nuevo en Render |
| «No hay conexión con el calendario» | En Panel > Ajustes, **Volver a conectar** |
| `redirect_uri_mismatch` | Falta la dirección del paso 3 o no coincide letra por letra |
| No arranca: «Faltan variables en el servidor» | Esas variables están vacías en Render, en **Environment** |
| Supabase avisa de que va a pausar el proyecto | Comprueba que el aviso del paso 4 sigue activo |
