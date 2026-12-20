# Plan de la primera release de DPStudio (rehecho el 16 dic 2026 desde el negocio)

## Cómo va (20 de diciembre de 2026)

Esto manda sobre lo de abajo, que se conserva como se escribió.

| Parte | Estado |
|---|---|
| Textos legales | Publicados el 17 de diciembre, con la opción A. Los productores se enteran por mensaje: la web no vuelve a pedir que acepten |
| Verificación de Google | **Aparcada.** Solo hará falta si se abre la web a productores desconocidos. Ya no es condición para publicar la release |
| Beats | Publicados el 18 de diciembre, con descargas desde el 20. Falta el tope de tráfico |
| Servicios de cada sesión | Publicados el 20 de diciembre: lo pidieron los productores |
| Repositorio público | Hecho |
| Tope de tráfico de los beats, capas (2.0), emails (2.1) y borrar a un artista (2.2) | Por hacer. Conviene empezar por el tope: si se agota el tráfico del mes, Render apaga toda la web |
| Rama `release-1` | Se crea al empezar el primero de esos bloques. En el repositorio actual todavía no existe |

## Contexto

El plan del 16 de diciembre (`docs/plan-primera-release.md`) daba por hecho que DPStudio iba a crecer: frenos contra abusos, Resend, Turnstile, avisos de fallos, pruebas en varios navegadores y una revisión legal pagada. Antes de encargar esa revisión has querido aclarar qué buscas con el proyecto. Tus respuestas cambian bastante el alcance:

| Pregunta | Respuesta |
|---|---|
| Objetivo | Que funcione bien para Manto, Mayo y algún productor conocido más. Además, es una pieza de portfolio que demuestra que sabes construirlo |
| Tamaño | De 2 a 5 productores |
| Dinero | Solo el dominio. Sin abogado y sin servidores de pago |
| Cobrar | En principio nunca; no se descarta en el futuro |
| Parte legal | Primero quieres entender cómo funciona y qué opciones hay |
| Verificación de Google | Sí, hay que hacerla (aparcada el 20 de diciembre) |
| Funciones | Los productores piden los beats. Cambiar la hora es idea tuya: se decide con lo que diga la beta |
| Portfolio | Código limpio y ordenado, con el repositorio **público**. El producto en marcha, con dominio y más gente, solo si el proyecto avanza: de momento, no |
| Fecha | Orientativa |
| Tiempo | Menos de 5 h a la semana |
| Alcance | Recortado a lo necesario |

**En una frase:** la release 1 es el cierre de la beta. Una herramienta fiable para un círculo pequeño, con el código presentable en público y la parte legal y la de Google en orden. No es un lanzamiento para crecer.

## Qué cambia respecto al plan anterior

| Se mantiene | Se recorta o se aplaza a «si crece» |
|---|---|
| Fases 0 y 1, ya publicadas | Revisión legal pagada (no hay presupuesto) |
| 2.0 Ordenar las capas, con `docs/arquitectura.md` y reglas de ESLint: es lo que enseña el portfolio | Resend, emails desde un dominio propio y Turnstile |
| 2.1 Bandeja de emails, versión mínima: marcar «enviado» después de salir, reintentos y abandonados visibles en `/admin`. Sin Resend | Frenos contra abusos en Postgres y caché de `/huecos` (2.5) |
| 2.2 Borrar a un artista, porque las condiciones lo prometen | Tabla `fallos`, errores del navegador y vigilante externo (2.6) |
| 2.8 Beats, con tope de tráfico, porque sin él Render puede apagar la web entera | WebKit y Android en las pruebas, y limpieza de columnas viejas (2.9) |
| Verificación de Google | Claves fuera de la base de datos, sesiones de 30 días y versión de los enlaces (2.2 y 2.3) |
| Repositorio público (nuevo) | 2.7 Cambiar la hora: solo si la beta lo pide (ver «Según la beta») |
| Parte legal sin abogado (nuevo; tú decides, ver abajo) | Comprar el dominio: ver «Decisiones que cambian» |

## Decisiones que cambian algo ya acordado

1. **Dominio.** Google ya aceptó `dpstudio.onrender.com` como dominio autorizado, así que la verificación no necesita uno propio. Para lo que se haría con él (emails desde el dominio y una imagen de producto), aún no hay motivo. **Recomendación:** no comprarlo ahora y dejarlo para cuando el producto en marcha entre en el portfolio. Se gastan 0 €.
2. **Emails.** Se siguen enviando por Gmail. Con 2 a 5 productores, el cupo de Gmail sobra.
3. **Copias de seguridad.** En un repositorio público, los artefactos de GitHub los puede descargar cualquiera con cuenta. Las copias van cifradas, pero ese no es sitio para ellas. **Recomendación:** pasar `copia.yml` a un repositorio privado aparte, por ejemplo `dpstudio-copias`, que solo guarde las copias. Así siguen siendo gratis.
4. **Cupo de GitHub Actions.** En un repositorio público, las pruebas no gastan minutos. El riesgo de quedarse sin cupo desaparece para las pruebas y queda solo para las copias, en el repositorio privado.

## La parte legal: lo que hay que saber para decidir

*No soy abogado: esto es un mapa para que decidas con criterio, no un asesoramiento. Las normas son el RGPD y la LOPDGDD (datos personales) y la LSSI (servicios por internet).*

**Quién es quién con los datos.**
- Con los datos de los **artistas** (nombre, email, Instagram, historial de ausencias), el responsable es cada **productor**, porque decide para qué los usa. Tú eres el **encargado del tratamiento**, porque los guardas por cuenta de ellos. Eso exige un **contrato de encargo** (art. 28 del RGPD), aunque el servicio sea gratis. Puede ser una cláusula que el productor acepta al darse de alta.
- Con los datos de los **productores** (cuenta, Google, email), el responsable eres tú.

**Qué hace falta tener.**

| Pieza | Qué es | Estado |
|---|---|---|
| Informar a los artistas | Quién trata los datos, para qué, cuánto tiempo y qué derechos tienen (art. 13) | Está `/[estudio]/privacidad`; hay que revisarlo |
| Informar a los productores | Lo mismo, para sus datos | Está `/privacidad` |
| Contrato de encargo | Lo que tú te comprometes a hacer con los datos de sus artistas | Borrador dentro de `/condiciones`; hay que comprobar que tiene lo que pide el art. 28 |
| Empresas que intervienen | Render, Supabase, Google y Cloudflare, con las transferencias fuera de la UE | Revisar que estén nombradas |
| Identificación del titular (LSSI) | Nombre, NIF, dirección y email. Si un servicio gratuito entre conocidos sin actividad económica está sujeto a la LSSI es dudoso: con «por si acaso» basta un email de contacto y tu nombre | Por decidir |
| Cookies | Solo hay una, la de sesión, que es técnica: no hace falta banner | Bien |
| Señal | El dinero va del artista al productor y DPStudio no lo toca. Las condiciones deben decir que el trato es entre ellos | Revisar el texto |
| Google, «Limited Use» | La verificación exige una frase concreta en la política de privacidad sobre el uso de los datos de Google | Falta |

**Opciones, de menos a más esfuerzo.**

| Opción | Coste | Qué cubre | Qué no cubre |
|---|---|---|---|
| A. **Facilita RGPD** (AEPD) y las guías de la AEPD sobre el deber de informar y sobre encargados, con revisión mía y tuya | 0 €; una tarde tuya | Textos de privacidad, registro de actividades y contrato de encargo para tratamientos de bajo riesgo, que es tu caso | La señal y la LSSI, y nadie con formación legal lo firma |
| B. A, más un favor: un conocido con formación legal lo lee | 0 € | Una segunda mirada | Depende de que haya alguien |
| C. Abogado especializado | Varios cientos de euros | Todo, con responsabilidad profesional | Fuera de presupuesto |
| D. Dejarlo como está | 0 € | — | Los textos siguen siendo borradores sin contrastar |

**Mi recomendación:** la A, y la B si aparece alguien. Con 2 a 5 productores conocidos, sin cobrar y con pocos datos, el riesgo práctico es bajo. Lo que más importa es cumplir lo básico: informar, tener el contrato de encargo, poder borrar datos (por eso se mantiene «borrar a un artista») y no guardar más de lo necesario. **La decisión es tuya y no hace falta tomarla hoy.** Va en el primer bloque del calendario.

## Contenido de la release 1, por prioridad

**Imprescindible (sin esto no sale):**
1. **Legal**, según la opción que elijas: textos revisados, contrato de encargo, la cláusula de Google y `VERSION_CONDICIONES` subida para que los productores acepten otra vez.
2. **Verificación de Google**: Search Console, la política de privacidad ya revisada, el vídeo y unos 10 días laborables de espera. Depende del punto 1.
3. **Bandeja de emails mínima (2.1).**
4. **Borrar a un artista (2.2).**
5. **Beats (2.8):** tope de tráfico, clave de Drive en un proyecto aparte y una prueba en un iPhone real dentro de Instagram.
6. **Repositorio público** (hecho el 16 de diciembre; el 20 se pasó a un repositorio nuevo con el historial limpio, y el anterior quedó privado como `DPStudio-antiguo`):
   - Historial revisado: no hay claves ni datos reales. Los commits antiguos conservan el email personal del autor; los nuevos usan el `noreply`.
   - Las copias se hacen en el repositorio privado `dpstudio-copias`.
   - Sin licencia: se puede ver, pero no reutilizar.
   - Queda pendiente un README pensado para quien llega de fuera.

**Portfolio (va con lo imprescindible porque es un objetivo):**
7. **Ordenar las capas (2.0)**, con `docs/arquitectura.md` y las reglas de ESLint que las hacen cumplir.

**Según la beta** (se decide en la última reunión con Manto y Mayo, a finales de enero):
8. Cambiar la hora de una sesión confirmada, solo si la han echado de menos.
9. Lo que pidan en las reuniones semanales, ordenado de más a menos valor.

**Si crece** (apuntado y sin fecha): todo lo de la columna derecha de «Qué cambia», más dominio propio, registro abierto y cobrar.

## Calendario (orientativo, con menos de 5 h a la semana)

Tu tiempo se va sobre todo en decidir, revisar, probar en el móvil y hablar con los productores. El código lo hago yo, y cada bloque te pide una o dos sesiones cortas.

| Cuándo | Qué | Qué te toca a ti |
|---|---|---|
| Hasta el 31 de diciembre | Solo arreglos de la beta | Reuniones semanales de 10 min |
| 1.ª semana de enero | Te preparo un resumen corto de la parte legal con los textos actuales al lado. Tú eliges A, B o D | 1 h para leer y decidir |
| Enero | 2.0 Capas, luego 2.1 Emails y 2.2 Borrar artista, en `release-1` | Revisar cada bloque, unos 30 min |
| Enero | Textos legales según la opción elegida | Una tarde con Facilita RGPD si eliges A |
| Finales de enero | Última reunión de la beta: ¿cambiar hora sí o no? | 30 min |
| Principios de febrero | Pedir la verificación de Google, con los textos ya publicados | Grabar el vídeo, unos 30 min |
| Febrero | Beats y el repositorio listo para hacerse público | Probar en el iPhone |
| Finales de febrero o marzo | Publicar la release 1 cuando Google haya verificado | Tu OK para subir a `main` |

Si el tiempo no da, se cae por este orden: lo de «Según la beta», después el README del portfolio y por último 2.0. Lo imprescindible no se cae; se retrasa.

## Verificación

- Cada bloque técnico sigue la verificación del plan anterior: `pnpm tipos`, `pnpm lint`, `pnpm test --maxWorkers=2`, `pnpm build` y `pnpm recorrido`, y en CI con Postgres.
- Antes de hacer público el repositorio:
  - Búsqueda en todo el historial de claves y datos personales.
  - Comprobar que `.env.local` y los datos de `.datos/` nunca se han subido.
  - Comprobar que las copias ya salen del repositorio privado.
- Fin de la release: textos publicados y aceptados por los productores, y una reserva de principio a fin de cada productor desde su móvil.

---

# Anexo técnico (del análisis del 16 dic)

El alcance lo manda la parte de arriba. De la Fase 2 de abajo solo van en la release 1 los apartados 2.0, 2.1 (versión mínima: sin Resend), el «borrar a un artista» de 2.2 y 2.8. Lo demás queda como referencia para «si crece». Las Fases 3 y 4 del análisis original las sustituye el calendario de arriba.

## Diagnóstico

**La base es sólida y no hay que rehacerla.**
- Capas claras: `dominio` puro, `servicios`, `integraciones` y `app`.
- Una sola puerta para cambiar estados (`dominio/transiciones.ts`), y la base de datos impide las dobles reservas (`reservas_sin_solapes`).
- Cada estudio está aislado de cuatro formas: `delEstudio`, una prueba que lee el código, una clave compuesta cliente-estudio y RLS.
- La entrada con Google usa state, nonce y PKCE. Las sesiones y los códigos se guardan como huella.
- Los permisos de Google son mínimos y van cifrados, y las copias también van cifradas.
- `Ctx` inyecta la base de datos, el reloj, el calendario y el email, lo que permite probarlo todo.

### Hallazgos (✔ = ya estaba en el plan anterior y lo he confirmado; ★ = nuevo; ↓ = gravedad corregida)

| # | Gravedad | Problema y consecuencia | Dónde | Fase |
|---|---|---|---|---|
| 1 ✔ | **Crítica, a medias** | Las copias con `extras` no se restauraban. Está arreglado, **pero sin commit**, y falta la prueba que lo impida otra vez | `scripts/restaurar.mjs` (`ORDEN`) | 0 |
| 2 ★ | Media | Drizzle solo aplica migraciones con `when` posterior a la última aplicada. Si una rama crea una migración con fecha anterior, en producción **se salta sin avisar**. Hoy está bien; con `release-1` en paralelo es un riesgo | `meta/_journal.json`, migrador | 0 |
| 3 ★ | Media-alta | El freno por conexión se fía de `cf-connecting-ip` o del **primer** valor de `x-forwarded-for`, que el propio cliente puede poner. Si Render no los reescribe, el freno se salta. Además vive en memoria y se borra con cada publicación | `servicios/frecuencia.ts` | 1 |
| 4 ✔ | Alta | Un solo tropiezo de Google (límite, 5xx o tiempo agotado) manda al productor el aviso de «calendario desconectado» | `revisarCalendario` en `tareas.ts`, `llamar` en `google.ts` | 1 |
| 5 ✔ | Media | Al aceptar el artista otra hora, no se vuelve a mirar el calendario del productor | `ejecutar` en `reservas.ts` | 1 |
| 6 ✔ | Media | Las consultas no tienen tiempo límite: una colgada para las tareas periódicas | `db/postgres.ts`, `instrumentation.ts` | 1 |
| 7 ✔↓ | Media | `despues()` solo convierte un éxito en error si falla la base de datos: los fallos de Google y de Gmail ya se capturan. El problema real es la **espera**: quien pide hora aguarda al calendario y a 2 emails, con hasta 10 s por llamada, y desde Instagram puede reintentar y toparse con «ya tienes una solicitud pendiente» | `despues` en `reservas.ts` | 1 |
| 8 ★ | Baja | Mientras Render publica, conviven dos instancias y dos tareas periódicas. Todo está pensado para repetirse, pero nada lo impide | `instrumentation.ts` | 1 |
| 9 ✔ | Alta | Emails: se marcan como enviados antes de salir, se abandonan a las 24 h sin dejar rastro en `/admin` y salen mientras la persona espera | `enviarPendientes` en `avisos.ts` | 2 |
| 10 ★ | Media | Los códigos y los enlaces de entrada se guardan en claro en `correos` (asunto y botón), y también en las copias. Quien lea la base de datos puede entrar en cualquier panel durante 15 minutos | `acceso.ts`, `correos` | 2 |
| 11 ✔ | Alta | Desde una conexión se agotan los 120 códigos diarios de un estudio en unas 6 h. `/huecos` llama a Google en cada visita, sin caché ni freno, y un bucle puede agotar el cupo de Google y cerrar el estudio | `acceso.ts`, `[estudio]/huecos` | 2 |
| 12 ✔ | Media | La clave que firma los enlaces está en la base de datos (y en las copias). La de los permisos se deriva del secreto de Google: cambiarlo desconecta todos los calendarios | `db/index.ts`, `google.ts` | 2 |
| 13 ✔ | Media | Accesos: la sesión dura 90 días y no se pueden cerrar las demás; cambiar el email no avisa al anterior; administrar dura lo mismo; tras un traspaso siguen valiendo los enlaces de respuesta viejos | `acceso.ts`, `altas.ts`, `claves.ts` | 2 |
| 14 ✔ | Media | Los enlaces del artista no caducan y no hay forma de recuperarlos | `claves.ts`, `r/[token]` | 2 |
| 15 ✔ | Media | No se puede borrar a un artista concreto, aunque las condiciones prometen ayudar a hacerlo | panel | 2 |
| 16 ✔ | Media | Los fallos solo están en los registros y en un contador en memoria. Los errores del navegador no se ven. `/api/salud` no dice si un calendario lleva horas sin sincronizar | `fallos.ts`, `error.tsx`, `api/salud` | 2 |
| 17 ✔ | Baja | Sin CSP ni `global-error.tsx`. En `copia.yml` los secretos van a todo el trabajo, con acciones sin fijar por SHA | `next.config.ts`, `copia.yml` | 1-2 |
| 18 ✔ | Media | GitHub nunca prueba contra Postgres (`PRUEBAS_PG` existe pero nadie lo activa), ni prueba en WebKit ni en Android | `pruebas.yml`, `playwright.config.ts` | 1-2 |
| 19 ✔ | Media | Cada subida, **a cualquier rama**, pasa todo (~14 min). Comparte el cupo gratis de Actions con las copias y la vigilancia: si se agota, se paran las copias | `.github/workflows` | 1 |
| 20 ✔ | **Alta al publicar beats** | El puente de audio no tiene tope. Si se agota el tráfico del mes, Render apaga **toda** la web | `beats/audio/[id]` (rama `beats`) | 2 |
| 21 ★ | Baja | Columnas y código que ya no se usan: `textos`, `referencia_url`, `aviso_mitad_en`, `sin_respuesta_en`, `quitarDelPrincipal`, el permiso `calendar.events.owned` y entradas viejas de `HISTORIAL` | `esquema.ts`, `google.ts`, `ficha-reserva.tsx` | 2 |
| 22 ★ | Baja | Cuerpos de email con datos personales guardados 12 meses, mientras viva la reserva | `correos` | 2 |
| 23 ★ | Baja | Cada visita a un estudio lee `entorno` y el estudio dos veces (metadatos y página) | `contexto.ts`, `pagina.ts` | 2 |

## Arquitectura del código: cómo está y qué cambiar

### Cómo está hoy
Son capas, cada una con su carpeta. Las de arriba usan las de abajo, nunca al revés:

```
Navegador ─► app/ ─────────────── páginas, acciones de formulario y rutas (la entrada)
             componentes/ ─────── lo que se ve
                 │
                 ▼
             servicios/ ───────── casos de uso: pedir hora, responder, entrar, ajustes, tarea periódica
              │        │        │
              ▼        ▼        ▼
          dominio/    db/    integraciones/
          reglas      tablas  Google (entrada y calendario) y email,
          puras       y migr. detrás de las interfaces Calendario y Correo
```

**Equivalencia con modelo-vista-controlador.** Next.js no sigue MVC al pie de la letra, pero se reconoce:

| MVC | Aquí | Ejemplos |
|---|---|---|
| Modelo | `dominio` (reglas), `servicios` (operaciones) y `db` (datos) | `transiciones.ts`, `reservas.ts`, `esquema.ts` |
| Vista | `componentes` y el JSX de cada `page.tsx` | `solicitud.tsx`, `ficha-reserva.tsx` |
| Controlador | `acciones.ts` (formularios), `route.ts` (direcciones sueltas) y la carga de datos de cada `page.tsx` | `[estudio]/acciones.ts`, `[estudio]/huecos/route.ts` |

Además, la parte de servicios sigue el patrón **puertos y adaptadores**. `Calendario` y `Correo` son interfaces, con una versión real (Google, Gmail) y otra de prueba. `servicios/contexto.ts` decide cuál se usa en cada caso y la mete en `Ctx`. Por eso las pruebas funcionan sin Google.

**Recorrido de «pedir hora»:**
1. `app/[estudio]/page.tsx` lee el estudio y pinta `solicitud.tsx`, que funciona en el navegador.
2. El navegador pide `/[estudio]/huecos`. Lo atiende `huecosLibres`, en `servicios/reservas.ts`: junta las reservas y lo ocupado de Google (`servicios/agenda.ts`) y aplica las reglas de `dominio/disponibilidad.ts`.
3. `enviarCodigo` (acción) llama a `pedirCodigo` (`servicios/acceso.ts`). El email se guarda en `correos` y sale por `integraciones/correo.ts`.
4. `enviarSolicitud` llama a `solicitar`: en una transacción crea el cliente, la reserva, su historial y sus avisos. Después se apunta en el calendario y salen los emails.
5. El productor responde con `accionProductor`, que llama a `ejecutar`. Este pide a `dominio/transiciones.ts` qué cambia y a quién avisar, y lo guarda todo junto.
6. Cada 5 minutos, `instrumentation.ts` lanza la tarea periódica (`servicios/tareas.ts`).

### Lo que está bien
- `dominio` es puro: no importa nada de fuera.
- Todo cambio de estado pasa por `transiciones.ts`.
- Las integraciones van detrás de interfaces.
- Las rutas de `app` son finas.

### Lo que chirría
| # | Problema | Dónde |
|---|---|---|
| A1 | Tres servicios dependen de Next.js (cookies, cabeceras, redirecciones), y así la capa de servicios queda atada a la web | `sesion-web.ts`, `frecuencia.ts`, `pagina.ts` |
| A2 | Un componente lee la base de datos y **escribe** mientras se pinta (`caducarVencidas`) | `componentes/ficha-reserva.tsx` |
| A3 | Los errores compartidos viven en `reservas.ts`: 7 servicios lo importan solo por eso | `servicios/reservas.ts` |
| A4 | Dependencia circular: `conexion` importa `tareas`, y `tareas` importa `conexion` | `conexion.ts`, `tareas.ts` |
| A5 | Dos archivos hacen demasiado. `reservas.ts` lleva errores, condiciones, huecos, solicitar, ejecutar y el panel. `avisos.ts` lleva enlaces, textos, la bandeja de salida, el envío y los topes | `reservas.ts`, `avisos.ts` |
| A6 | Las variables de entorno se leen en 9 archivos distintos, sin validar en un solo sitio | `contexto.ts`, `google.ts`, `correo.ts`… |
| A7 | Ayudas de presentación metidas en `dominio`: formato de fechas, rejilla de la semana, encuadre de la foto y tema | `dominio/formato.ts`, `semana.ts`, `encuadre.ts`, `tema.ts` |
| A8 | Nada obliga a respetar las capas: hoy se respetan porque se ha tenido cuidado | — |

### Estructura propuesta
No se fuerza MVC con carpetas de «modelos» y «controladores»: en Next.js, las rutas de `app` ya hacen de controlador, y forzarlo iría contra el framework. Se mantienen las capas, se terminan de separar y se hacen cumplir:

```
src/
  app/            rutas finas: leen datos de un servicio y pintan componentes
  componentes/    solo reciben datos: nunca llaman a servicios
  web/            lo que sabe de Next.js: sesión y cookies, IP, redirecciones (A1)
  servicios/      un caso de uso por archivo: solicitudes, reservas, panel, bandeja-correo, enlaces… (A5)
    errores.ts    los errores compartidos (A3)
  dominio/        reglas puras, igual que ahora
  presentacion/   formato, semana, encuadre, tema (A7)
  integraciones/  Google, Drive y email
  db/             esquema, migraciones, conexión
  config.ts       todas las variables de entorno, validadas con zod al arrancar (A6)
```

- **Reglas en ESLint** (`no-restricted-imports`) que fallan si se saltan (A8):
  - `dominio` no importa nada de fuera.
  - `servicios`, `db` e `integraciones` no importan `next/*`, `app`, `web` ni `componentes`.
  - `componentes` solo importa tipos de `servicios`.
- **A2:** un servicio `leerFicha` hace la lectura y la caducidad, y `FichaReserva` recibe los datos por props.
- **A4:** la tarea periódica recibe por parámetro lo que necesita de `conexion`.
- **`docs/arquitectura.md`** recoge este apartado, con el recorrido de «pedir hora». Cada carpeta lleva una línea en el README.

**Cuándo:** en los primeros pull requests de `release-1`, a principios de enero, antes de 2.1 y 2.7, que de todas formas reescriben `avisos.ts` y `reservas.ts`. En la beta no, para no mover archivos en `main`. Los arreglos de `main` posteriores se traen con `git merge`. **Coste:** medio. Casi todo es mover archivos e imports; las pruebas actuales lo protegen.

## Estructura de datos y servicios: qué cambiar aunque cueste y qué no

**Se cambia** (todo va en la Fase 2, salvo donde se indica):

| Cambio | Por qué | Coste |
|---|---|---|
| **Una bandeja de salida de emails de verdad**: estados, plazo de reserva, reintentos con esperas crecientes, abandonados visibles, proveedor intercambiable y primer intento en `after()` | Arregla #7, #9 y #10, y hace posible Resend con Gmail de reserva. `after()` es de mejor esfuerzo: el email ya está guardado y la tarea periódica es la que garantiza que sale | Medio |
| **Claves fuera de la base de datos, con versión** (`SECRETO_ENLACES`, `CLAVE_CIFRADO` con prefijo `v1:`) | Arregla #12, permite rotar claves y deja las copias sin claves | Medio |
| **El estado anti-abusos en Postgres** y una IP de cliente fiable | Arregla #3 y #11, y sobrevive a publicaciones y reinicios | Bajo |
| **Validar en los bordes**: `CHECK` en `reservas.estado` y zod al leer `reglas` | Un dato raro da un error claro, no un fallo a medias | Bajo |
| **Restricción de solapes sobre multirango** (`tstzmultirange` de la hora vigente y la propuesta) | La base de datos sigue impidiendo dobles reservas también durante un cambio de hora | Medio-alto |
| **Bloqueo consultivo** (`pg_try_advisory_lock`) en la tarea periódica | Arregla #8. Fase 1 | Bajo |
| **Observabilidad**: tabla `fallos`, errores del navegador y `/api/salud` completo | Arregla #16 | Medio |
| **Limpieza en dos tiempos**: la release deja de usar lo viejo y la siguiente lo borra | Arregla #21 sin romper el Rollback | Bajo |

**Valorado y descartado para esta release:**
- **Separar cuentas de estudios** (varias personas por estudio): fuera, lo decidiste hoy.
- **Renombrar `ajustes` a `estudios`**: es solo estético y arriesga el Rollback.
- **Cola de trabajos genérica, un proceso aparte o Redis**: con este volumen sobra, y cuesta dinero.
- **Cambiar el OAuth propio por una librería**: el actual es correcto y pequeño.
- **Dejar Render y Supabase gratis**: lo decidiste; el riesgo queda anotado abajo.

### Fase 2: rama `release-1` (enero; se publica después de la beta)
Sale de `main` y es temporal: recibe pull requests pequeños, cada arreglo de `main` se trae con `git merge` y al acabar la beta se une con un merge normal ([CONTRIBUTING.md](../CONTRIBUTING.md)). Regla: **en `main` no se crean migraciones** hasta unir las ramas (#2).

**2.0 Ordenar las capas (A1-A8):** lo primero de la rama, según «Estructura propuesta». Sin cambiar el comportamiento: las pruebas tienen que seguir en verde sin tocarlas, salvo las rutas de los imports.

**2.1 Bandeja de salida de emails (#7, #9, #10, #22)**
- Migración en `correos`: `estado`, `intentos`, `reservado_hasta`, `siguiente_intento`, `ultimo_error`.
- Reservar con plazo y marcar enviado solo después del éxito. Reintentos con espera creciente durante 48 h; después, abandonado: se ve en `/admin` y avisa al administrador.
- Tras enviarlos, vaciar el cuerpo de los códigos y enlaces de entrada. A los 30 días, vaciar el de los demás.
- `CorreoResend`, que cumple la interfaz `Correo`, con clave de idempotencia = `correos.clave`. Si falla o se llena, Gmail de reserva. Topes por proveedor (`TOPE_*` y el «de 500» de `/admin`).

**2.2 Claves y datos (#12, #15)**
- `SECRETO_ENLACES` en Render, con el **mismo valor** que hoy. `CLAVE_CIFRADO` propia, que descifra con la vieja y con la nueva.
- Volver a cifrar y quitar el secreto de la base de datos cuando la release esté asentada; antes, un Rollback desconectaría los calendarios.
- `CHECK` de estados y validación de `reglas` al leer, completando con `REGLAS_INICIALES`.
- **Borrar a este artista** en el panel: exige que no tenga nada activo, y quita sus reservas, emails y eventos.

**2.3 Accesos (#13)**
- La sesión caduca a los 30 días sin uso, con 90 como máximo. Botón **Cerrar sesión en los demás dispositivos**. Cookie con prefijo `__Host-`.
- Cambiar el email o la cuenta de Google cierra las otras sesiones y avisa al email anterior.
- Unir Google por email solo si es Gmail o lleva `hd`. Los demás entran por enlace y la unen desde Ajustes.
- Los enlaces de respuesta llevan una versión por estudio que cambia con cada traspaso o cambio de email. Los que ya se han enviado siguen valiendo.
- Administración: sesión de 1 día, registro de acciones y email al dueño al crear o usar un traspaso.

**2.4 Artistas sin cuenta (#14):** **Envíame mis reservas** en la página del estudio, con la misma respuesta exista o no la persona. El enlace caduca 30 días después de la sesión.

**2.5 Abusos y cabeceras (#3, #11, #17)**
- Tabla de frenos por huella de IP y por email, en Postgres. Freno también al pedir el enlace de entrada.
- `/huecos`: lo ocupado según Google se guarda 30-60 s por estudio, con freno por conexión. Solicitar, confirmar y aceptar siempre consultan de nuevo.
- Turnstile solo si el volumen de códigos es anormal. Probarlo en móviles reales dentro de Instagram.
- CSP (con Google, Turnstile y el audio de Drive), `Permissions-Policy` y `global-error.tsx`.

**2.6 Enterarse de los fallos (#16)**
- Tabla `fallos` sin datos personales, visible en `/admin` y con aviso por email. Recoge también los errores del navegador.
- `/api/salud` añade los calendarios sin sincronizar desde hace más de 1 h y los emails abandonados.
- Un vigilante externo gratuito cada 5 minutos en lugar de `vigilar.yml`, que además ahorra cupo.

**2.7 Cambiar la hora de una sesión confirmada**
- La hora vieja sigue en pie hasta que el artista acepta. Si rechaza o no contesta, nada cambia y se avisa al productor. El plazo sale de `plazoRespuesta` y nunca pasa del inicio de la sesión vieja.
- Columnas `cambio_inicio`, `cambio_fin`, `cambio_fin_bloqueo`, `cambio_vence_en`. `reservas_sin_solapes` pasa a un multirango con las dos horas. Antes, probarlo en PGlite y en Postgres 17.
- Acciones nuevas en `transiciones.ts`: proponer, aceptar, rechazar, retirar y caducar el cambio. `ocupados` incluye la hora propuesta.
- Al aceptar: se revisa el calendario, se mueve el evento, se reinician los recordatorios y la señal se mantiene. La página avisa si con la hora nueva ya no podrá cancelar.
- Interfaz en `ficha-reserva.tsx`, `agenda-productor.tsx` y `r/[token]/page.tsx`; textos en `plantillas.ts`.

**2.8 Beats (#20)**
- Tope de tráfico mensual (en Postgres) y freno por conexión en el puente: se apaga antes de que Render apague la web.
- Clave de Drive en un proyecto de Google aparte y con aviso de cuota: es visible en la página.
- Probar en un iPhone dentro de Instagram **antes** de publicar.

**2.9 Pruebas y limpieza (#18, #21, #23)**
- Recorridos públicos también en WebKit y en tamaño Android.
- La release deja de usar las columnas viejas, `quitarDelPrincipal` y el permiso sobrante; la siguiente los borra.
- `crearBase` sin consulta a la base de datos una vez que la clave esté en el entorno, y `cache()` de React para leer el estudio una sola vez por visita.

## Riesgos que quedan con 0 €
- Render gratis puede reiniciar en cualquier momento, y apaga la web si se agota el tráfico. Desaconseja usarlo en producción.
- Copias cada 6 h: se pueden perder hasta 6 h de datos.
- Si se agota el cupo de GitHub Actions, se paran las copias y las publicaciones automáticas.

