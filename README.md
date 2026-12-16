# DPStudio: reservas para productores musicales

Cada productor tiene su página. El cliente llega desde Instagram, pide un hueco libre y el productor decide. Qué hace y por qué está en [docs/definicion-producto.md](docs/definicion-producto.md).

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

En **Panel > Ajustes** se cambian las sesiones y sus precios (por hora, o por bloque: «las primeras 2 h por 50 €, y cada hora más 15 €»), los extras que el cliente puede añadir al reservar (como mezcla y máster), el horario, las cancelaciones, la señal, la foto y los datos del estudio. Los plazos que dependen de otros se calculan solos. Los emails son iguales para todos, con una nota opcional en el de confirmación.

Los datos se guardan en `.datos/`. Para empezar de cero, usa el botón del final de `/dev`.

## Comprobaciones

| Orden | Qué comprueba |
|---|---|
| `pnpm test` | Reglas, plazos, dobles reservas, accesos y conexión con Google |
| `pnpm test` con `PRUEBAS_PG` | Lo mismo contra Postgres, como la web publicada. Es lo que hace GitHub. Con Docker: `docker run --rm -d -p 127.0.0.1:55433:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine` y `PRUEBAS_PG=postgres://postgres@127.0.0.1:55433/postgres` |
| `pnpm recorrido` | El recorrido completo en Edge. Cierra antes `pnpm dev` |
| `pnpm tipos` y `pnpm lint` | Tipos y estilo del código |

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
| `src/servicios` | Reservas, avisos, acceso y tarea periódica |
| `src/integraciones` | Google (entrada y calendario), calendario de prueba y email |
| `src/app` | Páginas |

## Estado

Publicada y por invitación. Para abrirla a más gente falta:

- [ ] **Cambio a la versión para varios** y verificación de Google: [docs/cambio.md](docs/cambio.md).
- [ ] **Revisión legal** de las condiciones, el contrato de datos, la privacidad y la señal.
- [ ] **Alojamiento de pago**, si se usa en serio: Render desaconseja su plan gratuito para producción. Números en [docs/lanzamiento.md](docs/lanzamiento.md).

## Limitaciones conocidas

- Las sesiones no pueden pasar de medianoche.
- Cada estudio tiene una persona, una sala y un calendario principal.
- La hora es siempre la de España peninsular.
