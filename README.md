# Reservas para el estudio

El cliente llega desde Instagram, pide un hueco libre y el productor decide. Qué hace y por qué está en [docs/definicion-producto.md](docs/definicion-producto.md).

> **Está en pruebas.** Con `pnpm dev` todo es local: los emails no se envían y el calendario es de prueba hasta que [conectes Google Calendar](docs/conectar-google-calendar.md). Para enseñarla un rato desde tu equipo, sigue [la guía de la sesión de prueba](docs/sesion-de-prueba.md). Para dejarla encendida con gente de confianza, [la de la beta](docs/beta.md).

## Arrancar

```powershell
pnpm install
```

```powershell
pnpm dev
```

| Dirección | Qué es |
|---|---|
| http://localhost:3000 | Página del cliente |
| http://localhost:3000/panel | Panel del productor |
| http://localhost:3000/dev | Banco de pruebas: buzón, calendario y reloj |

## Probar el recorrido

1. En la página del cliente, pide una sesión. El código de 6 cifras está en el buzón de `/dev`.
2. Entra en el panel con `productor@ejemplo.test`. El enlace de entrada también llega al buzón.
3. Acéptala desde la lista, o ábrela para pedir una señal o proponer otra hora.
4. En `/dev`, adelanta el reloj para ver caducar un plazo o salir un recordatorio.
5. También en `/dev`, apunta un evento, mueve o borra el de una reserva, o simula que el calendario se desconecta.

Con `pnpm prototipo` otras personas pueden entrar desde su móvil mientras dure. Antes, lee [los pasos](docs/sesion-de-prueba.md).

En **Panel > Ajustes** se cambian las sesiones y sus precios, el horario, las cancelaciones, la señal, la foto y los datos del estudio. Los plazos que dependen de otros se calculan solos. Los emails son iguales para todos, con una nota opcional en el de confirmación.

Los datos se guardan en `.datos/`. Para empezar de cero, usa el botón del final de `/dev`.

## Comprobaciones

| Orden | Qué comprueba |
|---|---|
| `pnpm test` | Reglas, plazos, dobles reservas, accesos y conexión con Google |
| `pnpm recorrido` | El recorrido completo en Edge. Cierra antes `pnpm dev` |
| `pnpm tipos` y `pnpm lint` | Tipos y estilo del código |

## Cómo está organizado

| Carpeta | Contenido |
|---|---|
| `src/dominio` | Reglas puras. `transiciones.ts` es la única puerta para cambiar el estado de una reserva |
| `src/db` | Esquema y migraciones. La restricción `reservas_sin_solapes` impide las dobles reservas |
| `src/servicios` | Reservas, avisos, acceso y tarea periódica |
| `src/integraciones` | Calendario (Google y de prueba) y email (Gmail y de prueba) |
| `src/app` | Páginas |

## Qué falta para publicarla

Con `BETA=1` ya funciona publicada, para gente de confianza. Para clientes de verdad falta:

- [x] **Google Calendar:** [conectado](docs/conectar-google-calendar.md) y probado con una cuenta real. Al publicar, hay que autorizar también la dirección real en Google y sacar el proyecto del modo de pruebas.
- [ ] **Email:** en la beta sale de una cuenta de Gmail. Para clientes, una clase que cumpla `Correo` (`src/integraciones/correo.ts`) y un dominio verificado.
- [x] **Base de datos:** Postgres alojado (`abrirPostgres` en `src/db/index.ts`). Faltan copias automáticas: ahora se hacen con `pnpm copia`.
- [x] **Tarea periódica:** dentro del propio servidor (`src/instrumentation.ts`), que debe estar siempre encendido.
- [ ] **Alojamiento de pago y dominio:** el plan gratuito de Render no es para producción.
- [ ] **Revisión legal** de la señal, la cancelación y la privacidad.
- [ ] **Prueba en Instagram:** respuesta automática en conversaciones nuevas y antiguas, y el enlace directo al chat en iPhone y Android.

## Limitaciones conocidas

- Las sesiones no pueden pasar de medianoche.
- Está hecha para un solo productor, una sala y el calendario principal de su cuenta. Cómo pasar a varios: [docs/lanzamiento.md](docs/lanzamiento.md).
