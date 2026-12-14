# El cambio a la web para varios productores

La versión nueva está en la rama `varios`. La web que usa Manto no cambia hasta el paso 3.

## Fase 0, hecha el 14 de diciembre de 2026

| Pregunta | Resultado |
|---|---|
| ¿Acepta Google que `dpstudio.onrender.com` es tuya? | Sí, verificada en Search Console |
| ¿Vale como dominio autorizado? | Sí. **No hace falta comprar dominio** |
| ¿Cómo clasifica los permisos del calendario? | «Sensibles» los dos. Hay que pedir la verificación, gratis y con un vídeo |

## Qué cambia

| | Antes | Después |
|---|---|---|
| Página de Manto | `dpstudio.onrender.com` | `dpstudio.onrender.com/mantotheplug` |
| La raíz | Página de Manto | Explica qué es DPStudio, como exige Google |
| Entrar al panel | Enlace por email | Google, o el enlace por email |
| Calendario | Ve y cambia todos sus eventos | Solo ve cuándo está ocupado, y apunta las reservas en «Sesiones» |

Los enlaces de los emails ya enviados siguen funcionando, y no se pierde ningún dato.

## 1. Antes del cambio (tú, 20 min)

**En Render**, en **dpstudio > Environment**, añade:

| Variable | Qué poner |
|---|---|
| `EMAIL_ADMIN` | Tu email de Google con el que administrarás la web. **Sin esta, la versión nueva no arranca** y se queda la anterior |
| `TITULAR` | Tu nombre, o el de quien lleve el servicio. Sale en las condiciones y en la privacidad |
| `EMAIL_CONTACTO` | Un email público para dudas y datos. También se ve |

`EMAIL_PRODUCTOR` deja de usarse. No la borres hasta que todo funcione.

**Comprueba en Google**, en [Clientes](https://console.cloud.google.com/auth/clients), que están las dos direcciones de vuelta: `https://dpstudio.onrender.com/panel/calendario/vuelta` y `https://dpstudio.onrender.com/entrar/vuelta`.

**Copia automática:** sigue los pasos de [beta.md](beta.md#copias-de-seguridad). La página de privacidad dice que existe, así que tiene que estar.

**Lee los textos** de `/condiciones` y `/privacidad`. Son un borrador: valen para gente de confianza, y antes de abrir la web a más personas los tiene que revisar un profesional.

## 2. Copia (tú, 1 min)

```powershell
pnpm copia
```

## 3. El cambio (yo, con tu OK)

Paso la rama a `main` y la subo. Tarda unos 3 minutos. Compruebo la portada, la página de Manto, el panel, las condiciones y que los datos siguen.

**Si algo falla:**

1. En Render, **Events > Rollback** a la versión anterior.
2. La versión anterior no entiende los datos nuevos, así que hay que restaurar la copia en un proyecto vacío de Supabase. Los pasos están en [beta.md](beta.md#recuperar-una-copia). Son unos 15 minutos.

## 4. Después (Manto, 5 min)

1. Entra en `dpstudio.onrender.com/panel`. Con Google, si su cuenta es la del email del estudio. Si no, con el enlace por email, y luego en **Ajustes > Tu cuenta** la une.
2. En Ajustes, **conecta otra vez el calendario**. En la pantalla de Google hay que dejar marcadas las dos casillas. Hasta entonces, nadie puede pedirle hora.
3. Sus reservas pasan solas al calendario «Sesiones». Si no lo ve en el móvil, en la app de Google Calendar: menú, **Mostrar más**, y marcar «Sesiones».
4. Su enlace nuevo es `dpstudio.onrender.com/mantotheplug`.

## 5. El segundo productor

En `dpstudio.onrender.com/admin`, crea una invitación y envíale el enlace. Dura 30 días y vale una vez. Pídele que apunte dónde se atasca.

## 6. Pedir la verificación a Google

Cuando los dos lo usen bien. Mientras tanto caben 100 personas, que verán un aviso de «aplicación no verificada».

1. **Saca los emails a otro proyecto de Google**, para que esta verificación solo trate del calendario. Pasos en [beta.md](beta.md#emails-en-su-propio-proyecto).
2. En [Acceso a los datos](https://console.cloud.google.com/auth/scopes), deja solo `calendar.freebusy` y `calendar.app.created`. Quita `calendar.events.owned` y `gmail.send`.
3. En **Información de marca**, pon las páginas de privacidad y condiciones: `/privacidad` y `/condiciones`.
4. Graba un vídeo de 2 minutos, en inglés o con subtítulos, y súbelo a YouTube como **no listado**. Tiene que verse:
   - La portada, con la barra de direcciones.
   - **Continuar con Google**, y la pantalla de permiso con el nombre de la aplicación.
   - **Conectar Google Calendar** y sus dos casillas.
   - Una hora ocupada en su calendario que no se ofrece en la página del estudio.
   - Una reserva que aparece en el calendario «Sesiones».
5. En el **Centro de verificación**, justifica cada permiso. Puedes pegar esto:

   > **calendar.freebusy** — Producers publish a booking page. We read only busy time ranges from their primary calendar so that clients are never offered a time when the producer is busy. We do not need, and cannot see, event titles, guests or locations. Results are used on the fly and are not stored.

   > **calendar.app.created** — When a producer accepts a booking, we add it to a dedicated "Sesiones" calendar created by our app, and update or delete it if the booking changes. We never read or modify any other calendar. A narrower scope does not exist for this.

Google habla de unos 10 días laborables. Pueden escribir al email del proyecto con preguntas: hay que contestar.
