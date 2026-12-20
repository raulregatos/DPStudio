# DPStudio: reservas para productores musicales

Un productor con estudio pequeño recibe las peticiones de sesión por Instagram y las cuadra a mano: mensajes de ida y vuelta, el calendario abierto al lado y la duda de si el cliente aparecerá. DPStudio le da una página propia donde el artista ve los huecos libres y **pide** una sesión. Ninguna es firme hasta que el productor la acepta, con un toque desde el email. Si quiere, puede pedir una señal antes de confirmarla.

**Se usa de verdad.** Desde diciembre de 2026, dos productores lo usan con sus artistas en una beta cerrada, con su Google Calendar conectado y los emails saliendo por Gmail. La web está en [dpstudio.onrender.com](https://dpstudio.onrender.com) y se entra por invitación.

<p>
  <img src="docs/capturas/estudio.png" width="200" alt="Página del estudio con los tipos de sesión y la semana">
  <img src="docs/capturas/hueco.png" width="200" alt="Elegir día y hora, con el precio orientativo">
  <img src="docs/capturas/enviada.png" width="200" alt="Solicitud enviada, pendiente de confirmar">
  <img src="docs/capturas/panel.png" width="200" alt="Panel del productor con una solicitud desplegada">
</p>

*Capturas de la web local con el estudio de ejemplo. Los datos son de prueba.*

## Lo que hay debajo

- **Las dobles reservas las impide la base de datos.** Una restricción de exclusión de Postgres (`reservas_sin_solapes`, con `btree_gist`) rechaza dos reservas activas que se pisen, aunque lleguen a la vez. El código no tiene que acordarse de comprobarlo.
- **Cada estudio solo ve sus datos, con cuatro defensas.**
  1. Toda consulta pasa por `delEstudio()`.
  2. Una prueba lee el código fuente y falla si alguna consulta se lo salta.
  3. Una clave foránea compuesta impide mezclar clientes de dos estudios.
  4. Las tablas tienen seguridad por filas (RLS) en Postgres.
- **Una sola puerta para los estados.** `src/dominio/transiciones.ts` es una función pura: dice qué cambia y a quién hay que avisar. La reserva, su historial y sus avisos se guardan en la misma transacción.
- **Los emails no se pierden.** Primero se guardan en una tabla y después salen. Si Gmail falla, la tarea periódica lo reintenta durante un día.
- **Google, por puertos y adaptadores.** El calendario y el email son interfaces, con una versión real y otra simulada. Las pruebas no necesitan Google, y un servidor que imita a Google prueba los reintentos, los permisos retirados y las caídas.
- **El reloj se inyecta.** Todos los plazos (respuesta, señal, recordatorios) se prueban fijando la hora y, en la web local, adelantándola desde `/dev`.
- **Pruebas a tres niveles:**
  - Reglas puras.
  - Servicios contra una base de datos real: PGlite en local y Postgres 17 en GitHub.
  - Recorridos en el navegador con Playwright, en tamaño móvil.
- **Medir antes de fiarse.** El freno contra abusos necesitaba la IP real del cliente. Una ruta temporal en producción midió qué cabeceras ponen Cloudflare y Render, y cuáles puede falsear el cliente. Solo se usa la que no se puede falsear.
- **Copias cifradas.** Cada 6 horas, con criptografía de clave pública (X25519 y AES-GCM): quien hace la copia no puede abrirla. Una prueba comprueba que la restauración conoce todas las tablas y su orden.
- **0 € al mes.** Render y Supabase en su plan gratuito, con lo que eso obliga a vigilar: la web se duerme, el cupo de tráfico es limitado y la tarea periódica tiene que poder repetirse sin daño.

**Tecnologías:** Next.js 16 (App Router y Server Actions), React 19, TypeScript, Drizzle ORM, Postgres (Supabase) y PGlite, Luxon, Zod, Vitest, Playwright, la API de Google Calendar y Gmail, Render y GitHub Actions.

Qué hace y por qué está en [docs/definicion-producto.md](docs/definicion-producto.md). Lo que viene, en [docs/plan-primera-release.md](docs/plan-primera-release.md).

> **Está en pruebas.** Con `pnpm dev` todo es local: los emails no se envían y el calendario es de prueba hasta que [conectes Google Calendar](docs/conectar-google-calendar.md). Para enseñarla un rato desde tu equipo, sigue [la guía de la sesión de prueba](docs/sesion-de-prueba.md). La web publicada está en [docs/beta.md](docs/beta.md), y la beta con clientes reales, en [docs/primera-beta.md](docs/primera-beta.md).

## Arrancar

```powershell
pnpm install
```

```powershell
pnpm dev
```

| Dirección | Qué es |
|---|---|
| http://localhost:3000 | Portada del servicio |
| http://localhost:3000/mantotheplugg | Página de un estudio para sus clientes. La del estudio de ejemplo |
| http://localhost:3000/panel | Panel del productor |
| http://localhost:3000/admin | Invitaciones y estudios. En tu equipo se entra con `admin@ejemplo.test` |
| http://localhost:3000/dev | Banco de pruebas: buzón, calendario y reloj |

## Probar el recorrido

1. En la página del cliente, pide una sesión. El código de 6 cifras está en el buzón de `/dev`.
2. Entra en el panel con `productor@ejemplo.test`. El enlace de entrada también llega al buzón.
3. Acéptala desde la lista, o ábrela para pedir una señal o proponer otra hora.
4. En `/dev`, adelanta el reloj para ver caducar un plazo o salir un recordatorio.
5. También en `/dev`, apunta un evento, mueve o borra el de una reserva, o simula que el calendario se desconecta.

Con `pnpm prototipo` otras personas pueden entrar desde su móvil mientras dure. Antes, lee [los pasos](docs/sesion-de-prueba.md).

En **Panel > Ajustes** se cambian las sesiones y sus precios (por hora, o por bloque: «las primeras 2 h por 50 €, y cada hora más 15 €»), los servicios que el cliente puede añadir a cada una (como mezcla y máster), el horario, las cancelaciones, la señal, la foto, la carpeta de beats de Google Drive (y si se pueden descargar) y los datos del estudio. Los plazos que dependen de otros se calculan solos. Los emails son iguales para todos, con una nota opcional en el de confirmación.

Los datos se guardan en `.datos/`. Para empezar de cero, usa el botón del final de `/dev`.

## Comprobaciones

| Orden | Qué comprueba |
|---|---|
| `pnpm test` | Reglas, plazos, dobles reservas, accesos y conexión con Google |
| `pnpm test` con `PRUEBAS_PG` | Lo mismo contra Postgres, como la web publicada. Es lo que hace GitHub. Con Docker: `docker run --rm -d -p 127.0.0.1:55433:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine` y `PRUEBAS_PG=postgres://postgres@127.0.0.1:55433/postgres` |
| `pnpm recorrido` | El recorrido completo en Edge. Cierra antes `pnpm dev` |
| `pnpm tipos` y `pnpm lint` | Tipos y estilo del código |

## Cómo se trabaja

Con GitHub Flow: cada cambio va en una rama corta y entra en `main` por pull request, con las pruebas en verde y un commit en formato Conventional Commits. Publicar es unir. Los pasos, en [CONTRIBUTING.md](CONTRIBUTING.md).

## Cada dato, de su estudio

Es la regla más importante del código. Cada fila de `ajustes` es un estudio, y casi todas las tablas llevan `estudio_id`.

- **De dónde sale el estudio:** de la dirección, de la sesión o de un enlace firmado. Nunca de algo que envíe el navegador.
- **`Ctx`** es una petición dentro de un estudio, y **`Base`**, una que no está en ninguno. Las funciones que tocan datos piden un `Ctx`.
- **Toda consulta lleva `delEstudio(ctx, tabla)`**. `tests/servicios/estudios.test.ts` lee el código y falla si alguna se lo salta, además de intentar colarse de un estudio a otro.

## Cómo está organizado

| Carpeta | Contenido |
|---|---|
| `src/dominio` | Reglas puras. `transiciones.ts` es la única puerta para cambiar el estado de una reserva |
| `src/db` | Esquema y migraciones. La restricción `reservas_sin_solapes` impide las dobles reservas |
| `src/servicios` | Reservas, avisos, acceso, descargas de beats y tarea periódica |
| `src/integraciones` | Google (entrada y calendario), calendario de prueba y email |
| `src/app` | Páginas |

## Estado

Beta cerrada con clientes reales del 17 de diciembre de 2026 al 31 de enero de 2027. Lo que falta para la primera versión (tope de tráfico de los beats, ordenar las capas del código, emails con reintentos visibles y borrar a un artista) está en [docs/plan-primera-release.md](docs/plan-primera-release.md).

## Limitaciones conocidas

- Las sesiones no pueden pasar de medianoche.
- Cada estudio tiene una persona, una sala y un calendario principal.
- La hora es siempre la de España peninsular.
