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

1. Entra en **New > Blueprint** y conecta GitHub dando permiso solo al repositorio `studio-mantotheplug`.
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

Entra en `https://TU-DIRECCION/panel` con el email del productor. En Ajustes, rellena los datos del estudio, el horario y los precios, y conecta Google Calendar. **Hasta que no se conecta, la web no ofrece huecos.**

## Para el productor

- Tu página para clientes es `https://TU-DIRECCION`. Pásala solo a gente de confianza.
- Cuando alguien pida una sesión te llega un email. Puedes responder desde ahí o en `/panel`.
- Lo que apuntes en tu Google Calendar como «Ocupado» quita ese hueco.
- No pidas señales de dinero durante la prueba.
- Apunta lo que eches en falta, lo que te sobre y lo que no entiendas.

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
