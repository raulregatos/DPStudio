# Primera beta con clientes reales

Manto y Mayo usan la web con sus artistas. Cerrada, por invitación y gratis. Del 17 de diciembre de 2026 al 31 de enero de 2027.

## Antes de empezar

- [x] El permiso de los emails no caduca. Comprobado el 14 de diciembre.
- [x] En GitHub, **Pruebas** y **Vigilar la web** (en `DPStudio`) y **Copia de seguridad** (en el privado `dpstudio-copias`) salen en verde.
- [x] Una copia de GitHub se abre con tu clave privada. Pasos en [beta.md](beta.md#ensayar-la-recuperación).
- [x] Cada productor, desde su móvil: alguien le pide sesión, la acepta, la ve en su calendario y la cancela.
- [x] Los emails llegan a la bandeja de entrada, no a correo no deseado. Probado con Gmail y con Outlook o iCloud.
- [x] Cada productor ha revisado dirección, horario, precios, antelación, cancelación y señal.
- [x] Has leído `/condiciones` y `/privacidad`, y estás de acuerdo.

Si falta algo, se retrasa.

## El arranque

1. **Jueves 17 de diciembre.** Cada productor pasa el enlace por chat a 2 o 3 clientes de confianza.
2. **Lunes 21.** Si no ha habido ningún fallo grave, ponen el enlace en la bio y la respuesta automática en Instagram. El texto está en **Ajustes > Respuesta automática de Instagram**.

### Mensaje para cada productor

> Ya puedes usar la web con clientes de verdad. Empieza con 2 o 3 de confianza y pásales tu enlace por chat.
>
> Cuatro cosas:
> 1. Activa las notificaciones de Gmail en el móvil. Cada solicitud te llega por email y, si no contestas a tiempo, caduca.
> 2. Apunta tus cosas en tu calendario principal de Google, como «Ocupado». Lo que esté en otro calendario no quita huecos.
> 3. Si la web no abre, tranquilo: tus sesiones confirmadas siguen en tu Google Calendar.
> 4. Si algo falla, mándame una captura.

## Cambios durante la beta

**Precios por bloque y extras.** En Ajustes, cada sesión cobra por hora o por bloque, y hay una lista de extras que el cliente puede añadir al pedirla. Mensaje para cada productor:

> Ya puedes poner tus precios como los cobras. En Ajustes > Sesiones y precios, elige «Por bloque» para cobrar, por ejemplo, las primeras 2 horas por 50 € y cada hora más a 15 €. En «Extras al reservar» puedes añadir mezcla y máster: el artista lo marca al pedir la sesión y te llega en el email. Las reservas que ya tienes no cambian.

**Servicios de cada sesión.** Mayo avisó de que el artista no veía la mezcla y máster hasta después de elegir la hora, y de que los extras salían en todas las sesiones. Ahora cada sesión tiene los suyos, se ven al elegirla y, al marcarlos, el título y el precio los incluyen: «Sesión rec + Mix&Master». Al publicarlo, los extras de antes se copian a todas las sesiones de cada estudio. Mensaje para cada productor:

> Ahora cada sesión tiene sus propios servicios, y el artista los ve desde el principio, con el precio ya sumado. Los que tenías están puestos en todas tus sesiones: entra en Ajustes > Sesiones y precios y quita los que no tocan en cada una. Las reservas que ya tienes no cambian.

## Cada día y cada semana

- **Cada día:** mira `/admin`. Lo importante son las **caducadas sin respuesta**: cada una es un cliente que se ha quedado esperando.
- **Cada semana:** 10 minutos con cada productor. Qué ha fallado, y qué ha tenido que hacer por chat porque la web no lo hace.
- **Cambios:** solo arreglos, por la mañana y entre semana. Las ideas se apuntan para el final.

## Si algo falla

| Qué pasa | Qué hacer |
|---|---|
| Dos sesiones a la misma hora, una confirmación que no llega o datos de un estudio en otro | **Para la beta.** En `/admin`, pulsa **Suspender** en cada estudio: no entran solicitudes, y las sesiones confirmadas siguen. Después se busca la causa |
| La web no abre | En Render, **Events > Rollback** si acabas de publicar. Si no, **Logs**. Avisa a los dos: sus sesiones están en su calendario |
| GitHub te escribe | Abre la ejecución que ha fallado: dice qué pasa |
| Lo demás | La tabla de [beta.md](beta.md#si-algo-no-va) |

## La pestaña de beats

Publicada el 18 de diciembre, durante la beta y no al final: el productor pidió tags y ver cómo se lee cada archivo, y quería probarlos antes de Año Nuevo. Probada en un iPhone, dentro de Instagram: suena bien.

- **Cada productor** pega su carpeta de Drive en **Ajustes**. El enlace suelto de la portada se quitó: solo hay pestaña, con el nombre que elija cada uno. Quien enlazaba a su carpeta de Drive pasó a tenerla sin tocar nada.
- **Los artistas pueden descargar los beats**, diciendo quiénes son: lo pidieron los productores. Cómo funciona, en [beta.md](beta.md#descargas).
- **El tag sale solo del nombre del archivo.** Es uno por beat, de la lista de `TAGS` en `src/dominio/beats.ts`, y si el nombre no dice ninguno, el beat no lleva tag. Sirve «Trap 140 Am @usuario» y «TÍTULO (140 Fm, Trap) @usuario». En Ajustes, **Cómo se leen tus beats** enseña qué se lee de cada archivo.
- **Pendiente:** cerrar con el productor la lista de tags. Sin el estilo en el nombre no hay chip: en Mayo, 31 de 35 beats no lo dicen.

## Cómo termina

El 31 de enero se da por buena si:

- No ha habido ningún fallo grave.
- Caducan sin respuesta menos de 1 de cada 10 solicitudes.
- Los dos quieren seguir, y la usan sin ayuda.

Si sigue, se abre la web a Google:

1. Quitar la línea de `X-Robots-Tag` en `next.config.ts`. Hoy pide a los buscadores que no la enseñen.
2. En Google Search Console, con la cuenta de la web, añadir `https://dpstudio.onrender.com/sitemap.xml`. La verificación va en la variable `GOOGLE_VERIFICACION` de Render.

Con eso se decide qué construir primero: cambiar la hora de una sesión confirmada, avisos en el móvil o apuntar sesiones a mano. También si se invita a más gente, que antes necesita la revisión legal y la verificación de Google: [lanzamiento.md](lanzamiento.md).
