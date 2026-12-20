# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

DPStudio: reservas para productores musicales. Cada estudio tiene su página (`/[estudio]`), el cliente pide un hueco y el productor decide desde `/panel`. Qué hace y por qué: `docs/definicion-producto.md`.

**Todo va en español:** identificadores, comentarios, textos de la web, documentación y mensajes de commit (Conventional Commits, `tipo: descripción`, p. ej. «fix: el freno por conexión solo se fía de la IP de Cloudflare»).

## Comandos

| Orden | Para qué |
|---|---|
| `pnpm dev` | Web local en http://localhost:3000. Datos en `.datos/bd` (PGlite), emails y calendario simulados. `/dev` es el banco de pruebas: buzón, calendario, reloj y «Vaciar los datos» |
| `pnpm test` | Vitest: `tests/dominio` y `tests/servicios`, cada prueba con su base de datos en memoria |
| `pnpm test tests/servicios/reservas.test.ts` / `pnpm test -t "texto"` | Un archivo / pruebas por nombre |
| `PRUEBAS_PG=postgres://postgres@127.0.0.1:55433/postgres pnpm test` | Lo mismo contra Postgres, como hace GitHub. Servidor: `docker run --rm -d -p 127.0.0.1:55433:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine` |
| `pnpm recorrido` | Playwright en el Edge de Windows (`channel: "msedge"`), móvil 375×812. Levanta la web en el puerto 3100 con `.datos/pruebas` y `.next/pruebas`, y un Google falso en el 3101. El README pide cerrar antes `pnpm dev` |
| `pnpm recorrido tests/recorrido/panel.spec.ts` | Un solo recorrido |
| `pnpm tipos` | `next typegen && tsc --noEmit`. Regenera los tipos de rutas: si `tsc` se queja de `.next/types` viejos de otra rama, esto lo arregla |
| `pnpm lint` | ESLint (config de Next) |
| `pnpm migracion` | `drizzle-kit generate` tras cambiar `src/db/esquema.ts` |
| `pnpm prototipo` | Abre la web local a internet un rato con cloudflared. Pasos en `docs/sesion-de-prueba.md` |
| `pnpm copia` / `pnpm restaurar <archivo>` / `pnpm claves-copia` | Copias cifradas de la base publicada. Pasos en `docs/beta.md` |

CI (`.github/workflows/pruebas.yml`) pasa `tipos`, `lint`, `test` con Postgres, `build` y el recorrido en cada pull request y en `main` y `release-1`. `titulo.yml` comprueba el título del pull request.

## Publicar

Se trabaja con GitHub Flow: rama corta, pull request y squash a `main`. El ciclo completo, los nombres y las versiones, en `CONTRIBUTING.md`.

**Unir a `main` es publicar para clientes reales**: Render (`render.yaml`) despliega solo cuando las pruebas de GitHub salen bien. No unas un pull request ni subas a `main` sin el OK explícito del usuario. Antes de pedirlo, pasa `/code-review`, y `/security-review` si toca accesos o datos. Las acciones de GitHub van fijadas por SHA con la versión en un comentario: al actualizarlas, cambia los dos. Operación diaria, límites del plan gratuito y vuelta atrás: `docs/beta.md`.

**El repositorio es privado desde el 20 de diciembre de 2026, pero trátalo como público:** volverá a serlo. No cambies su visibilidad: el historial tiene un enlace real de Drive. Nunca subas claves, `.env*`, copias, enlaces de Drive de los productores ni datos reales (emails, teléfonos o Instagram de clientes): en pruebas y ejemplos, dominios `.test`. Las copias cifradas las hace el repositorio privado `dpstudio-copias`, que descarga `main` de este con una clave de solo lectura. Las skills de `.claude/skills/` son de terceros y solo viven en local.

## Tres modos de ejecución (`src/servicios/contexto.ts`)

- **Local** (`NODE_ENV !== "production"`): PGlite en `CARPETA_DATOS` (por defecto `.datos/bd`) con el estudio de ejemplo `mantotheplugg`, `CorreoSimulado`, `CalendarioSimulado` hasta conectar Google, `/dev` disponible y reloj que se adelanta desde `/dev` (`reloj_desfase_ms` en la tabla `entorno`). Admin: `admin@ejemplo.test`; productor: `productor@ejemplo.test`.
- **Prototipo** (`PROTOTIPO=1`, compilada): datos locales con emails de verdad. Sin `/dev`.
- **Beta** (`BETA=1`): Postgres en `DATABASE_URL` (Supabase), Gmail por API, sin calendario de prueba. Si falta alguna variable de `NECESARIAS`, no arranca. En producción sin `BETA` ni `PROTOTIPO` se niega a abrir.

## Arquitectura

Capas, de arriba abajo; una capa nunca importa a las de arriba (hoy no lo impone ESLint, se respeta a mano):

- `src/app`: rutas finas. `acciones.ts` son las acciones de formulario y `route.ts` las direcciones sueltas.
- `src/componentes`: lo que se ve.
- `src/servicios`: casos de uso (pedir hora, responder, entrar, ajustes, tarea periódica). Reciben un `Ctx`.
- `src/dominio`: reglas puras, sin importar nada de fuera. Probadas en `tests/dominio`.
- `src/db`: esquema Drizzle, migraciones y apertura de PGlite o Postgres (`abrirDb` / `abrirPostgres` aplican migraciones al arrancar).
- `src/integraciones`: Google (entrada OAuth y Calendar) y email, detrás de las interfaces `Calendario` y `Correo`, cada una con versión real y simulada.

**`Base` y `Ctx`.** `Base` es una petición fuera de cualquier estudio; `Ctx` añade `estudio`, `calendario` y `google`. Llevan la base de datos, el correo, el reloj (`ahora`), el secreto de los enlaces y `segundoPlano` (usa `after()` de Next en una petición y espera en el acto fuera de ella). Por eso las pruebas corren sin Google y fijan la hora: usa `ctx.ahora`, no `new Date()`, salvo que se quiera el reloj real a propósito (como `enTurno`).

**Cada dato, de su estudio.** Es la regla más importante. Cada fila de `ajustes` es un estudio y casi todas las tablas llevan `estudio_id`.
- El estudio sale de la dirección, de la sesión o de un enlace firmado; nunca de algo que envíe el navegador.
- Toda consulta a una tabla con estudio lleva `delEstudio(ctx, tabla)`. `tests/servicios/estudios.test.ts` lee el código fuente y falla si alguna se lo salta, además de intentar colarse de un estudio a otro. Las tablas también tienen RLS (migraciones `0003` y `0004`).

**Estados de una reserva.** Solo cambian a través de `src/dominio/transiciones.ts` (`aplicar`, `accionAutomatica`), que dice qué cambia y a quién avisar. `ejecutar` (`src/servicios/reservas.ts`) lo guarda todo junto: reserva, historial y avisos. Las dobles reservas las impide la base de datos con la restricción de exclusión `reservas_sin_solapes` (`btree_gist`); `esSolape()` reconoce su error.

**Emails.** Se guardan primero en la tabla `correos` y salen después con `enviarPendientes` (`src/servicios/avisos.ts`). En local aparecen en el buzón de `/dev`.

**Tarea periódica.** `src/instrumentation.ts` la lanza dentro del propio servidor (cada 30 s en local, 5 min en la beta) y llama a `ejecutarTodas` (`src/servicios/tareas.ts`): por cada estudio aplica las acciones automáticas que tocan (`accionAutomatica`), revisa el calendario, limpia y envía los emails pendientes. `enTurno` evita que dos servidores pasen a la vez mientras Render publica, pero todo tiene que poder repetirse sin daño: cada acción vuelve a comprobar si toca y cada aviso lleva una clave única.

**Fechas y dinero.** La hora es siempre la de `Europe/Madrid` (luxon) y una sesión no puede pasar de medianoche. Los importes van en céntimos.

## Migraciones y copias

- Tras `pnpm migracion`, revisa el SQL generado en `src/db/migraciones`.
- Toda tabla nueva va en `ORDEN` de `scripts/tablas.mjs`, después de las que necesita, o `pnpm restaurar` rechaza las copias. Lo comprueba `tests/servicios/copias.test.ts`.
- Drizzle se salta en producción, sin avisar, una migración con `when` anterior a la última aplicada. Con migraciones en ramas paralelas, vigila el orden de `meta/_journal.json` (también lo comprueba `copias.test.ts`).

## Pruebas

- `tests/servicios/base.ts`: `baseNueva()` da una base vacía (PGlite en memoria, o una base nueva en Postgres con `PRUEBAS_PG`), `contextoDe(db, PRIMERO)` entra en el estudio de ejemplo y `otroEstudio(db)` crea otro.
- `tests/recorrido/ayudas.ts`: los recorridos manejan la web como una persona y usan `/dev` para leer el buzón y adelantar el reloj. Van con un solo worker porque comparten datos y reloj.
- `tests/google-falso.ts` imita la parte de Google que se usa; Playwright fuerza `GOOGLE_FALSO_URL` aunque haya credenciales en `.env.local`. `z-google.spec.ts` va el último a propósito.

## Documentación

`docs/beta.md` (la web publicada y su operación), `docs/primera-beta.md` (beta con clientes reales), `docs/cambio.md` (paso a varios productores y verificación de Google), `docs/lanzamiento.md` (costes), `docs/conectar-google-calendar.md` y `docs/sesion-de-prueba.md`. Las variables de entorno locales están en `.env.example`; las de la web publicada van en Render.
