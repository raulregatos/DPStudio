# Reservas para productores musicales: definición del producto

Versión 2 · 12 de diciembre de 2026 · Primera versión construida en local

**Cómo leer las marcas**
- **[supuesto]**: propuesta razonable que ningún productor ha contrastado. Siempre es configurable.
- **[por comprobar]**: dato técnico o legal que hay que confirmar antes de construir.

---

## 1. Problema y objetivo

Un productor con estudio pequeño recibe las peticiones por Instagram y las gestiona a mano. Responde, pregunta qué quiere el cliente, mira el calendario, propone huecos, espera, apunta la cita y confía en que el cliente aparezca.

Eso le cuesta en tres sitios **[supuesto]**:
- **Tiempo:** muchos mensajes para cerrar una sola sesión.
- **Oportunidades:** quien no recibe respuesta pronto puede irse a otro estudio.
- **Ingresos:** una ausencia sin aviso es un hueco que ya no se vende.

**Objetivo:** que el productor solo tome una decisión por reserva, y que esa decisión llegue con toda la información delante.

**Principio central:** el cliente no reserva, *solicita*. Ninguna sesión es firme hasta que el productor la aprueba.

### Usuarios

| Quién | Qué necesita | Qué no tolera |
|---|---|---|
| **Productor** que se autogestiona | Menos mensajes, calendario fiable, filtrar a quien no va en serio | Otra aplicación que vigilar, perder el trato directo |
| **Cliente**, normalmente artista, que llega por Instagram | Saber qué huecos hay y tener respuesta pronto | Registrarse, formularios largos, no saber en qué estado está su petición |

### Alcance

| Dentro | Fuera de la primera versión |
|---|---|
| Horas de estudio con el productor presente | Alquiler de sala y encargos sin cita (mezcla, máster, beats) |
| Instagram como canal de entrada y de conversación | WhatsApp y bot conversacional |
| Aprobación manual y señal opcional | Pago con tarjeta y facturación |
| Por estudio: un productor, una sala, un Google Calendar | Varias salas, otros calendarios, app nativa |

---

## 2. Recorrido del cliente

### 2.1 Instagram

El cliente escribe y recibe una respuesta automática con el enlace. El enlace también está en la bio. Si su consulta es otra, sigue hablando por el chat como siempre.

### 2.2 Página de solicitud

Página pensada para el móvil, sin registro y en tres pasos.

1. **Sesión.** Tipo (p. ej. grabación o producción), duración y precio orientativo, si el productor quiere mostrarlo.
2. **Hueco.** Solo se ven las horas libres. No se muestra nada de lo que hay en el calendario del productor.
3. **Datos.**
   - Nombre.
   - Usuario de Instagram.
   - Email, que se comprueba con un código. Es el único canal de los avisos, así que un error al escribirlo dejaría al cliente sin noticias.
   - Un mensaje, opcional. No se pide nada más: cada campo de sobra es gente que vuelve al chat.

   Al pedir la sesión se aceptan las condiciones de cancelación, que se pueden desplegar ahí mismo.

Al enviar ve: *"Solicitud enviada. Todavía no está confirmada."*, junto a la fecha límite de respuesta.

### 2.3 Página de estado

Cada solicitud tiene un enlace privado que llega por email. Desde ahí el cliente consulta el estado y, según el momento, puede:
- Cancelar.
- Aceptar o rechazar otra hora.
- Ver las instrucciones de la señal y pulsar *Ya he pagado*.
- Responder al recordatorio con *Asistiré*.

---

## 3. Recorrido del productor

### 3.1 Configuración inicial

1. Entra con un enlace que recibe por email, sin contraseña. Al publicar, conectará también su Google Calendar.
2. Revisa su horario y los valores por defecto (sección 5).
3. Define los tipos de sesión y, si quiere, sus precios.
4. Escribe las instrucciones de la señal, p. ej. su número de Bizum.
5. Copia la respuesta automática en Instagram y el enlace en la bio.

### 3.2 Llega una solicitud

Recibe un email y en su calendario aparece el evento **"PENDIENTE · Nombre · Tipo de sesión"**. El botón del email abre la ficha **sin entrar en el panel**, así que confirmar son dos toques. El evento del calendario también enlaza a la ficha, pero pide entrar, porque un calendario puede estar compartido:

> **Grabación de voz · sábado 16:00-19:00**
> Nombre · @usuario · "Quiero grabar dos temas, tengo las bases"
> Sesiones anteriores: 2 realizadas, 0 ausencias
> Responde antes del jueves a las 18:00

| Acción | Qué ocurre |
|---|---|
| **Confirmar** | El evento pasa a firme y se avisa al cliente |
| **Pedir señal** | Se elige el importe y el cliente recibe las instrucciones |
| **Proponer otra hora** | El bloqueo pasa al hueco nuevo y el cliente decide. Se puede pedir señal a la vez |
| **Rechazar** | El hueco se libera y se avisa al cliente, con un motivo opcional |
| **Hablar por Instagram** | Abre el chat con el cliente. No cambia el estado |

Las acciones se ejecutan en la ficha, nunca al abrir el enlace del email. Así, un filtro de correo que visite los enlaces no puede confirmar una reserva por error.

El enlace del email solo sirve para responder a esa solicitud. Una vez resuelta, deja de mostrar los datos del cliente. Cancelar, marcar ausencias y los ajustes exigen entrar en el panel. Quien tenga acceso al correo del productor, o reciba ese email reenviado, puede responder por él.

### 3.3 Señal

El productor comprueba el cobro en su propia cuenta y pulsa *Señal recibida*. El servicio no mueve dinero ni puede saber si el pago se ha hecho.

### 3.4 Después de la sesión

No tiene que hacer nada: la reserva pasa sola a "Realizada". Si el cliente faltó, pulsa *No se presentó* durante los 7 días siguientes.

---

## 4. Estados

| Estado | Calendario | Puede pasar a |
|---|---|---|
| **Solicitada** | Bloqueo provisional | Confirmada · Esperando señal · Rechazada · Caducada · Cancelada |
| **Esperando señal** | Bloqueo provisional | Confirmada · Caducada · Cancelada |
| **Confirmada** | Evento firme | Realizada · No presentado · Cancelada |
| **Realizada** | Evento conservado | No presentado, durante 7 días |
| **No presentado** | Evento conservado | Final |
| **Rechazada · Caducada · Cancelada** | Hueco libre | Final |

Mientras hay una propuesta de cambio de hora, la reserva sigue en **Solicitada**:
- **El cliente acepta:** pasa a Confirmada, o a Esperando señal si se pidió.
- **El cliente la rechaza:** pasa a Cancelada y se le ofrece hacer otra solicitud.
- **No contesta:** pasa a Caducada.

---

## 5. Reglas

### 5.1 Valores por defecto

Todos son **[supuesto]**. El productor elige el horario, las duraciones, el margen, las antelaciones, su plazo para responder y la cancelación. Los demás se calculan a partir de esos, para que siempre encajen.

| Regla | Valor inicial |
|---|---|
| Horario de sesiones | Lunes a sábado, 11:00-21:00 |
| Duración mínima / máxima | 2 h / 8 h |
| Margen entre sesiones | 30 min |
| Antelación mínima / máxima | 24 h / 60 días |
| Plazo del productor para responder | 24 h, y como tarde 12 h antes de la sesión. Si queda menos de un día, la mitad de lo que quede |
| Plazo del cliente ante otra hora | 24 h, y como tarde 12 h antes de la sesión |
| Plazo para pagar la señal | 24 h, y como tarde 6 h antes de la sesión |
| Importe sugerido de la señal | 30 % del precio; sin precio, lo escribe el productor |
| Cancelación con devolución de la señal | Hasta 48 h antes |
| Recordatorio con respuesta | 72 h antes |
| Solicitudes sin resolver por cliente | 1 |
| Conservación del historial de ausencias | 12 meses |

El recordatorio sale 24 h antes de que venza la cancelación gratuita, para que el cliente aún pueda cancelar sin perder la señal.

### 5.2 Calendario

- El **calendario** manda sobre la disponibilidad: cualquier evento marcado como ocupado bloquea el hueco.
- El **servicio** manda sobre el estado de la reserva. Si el productor mueve o borra el evento a mano, se le pregunta qué quiere hacer y no se cancela nada por sorpresa.
- La disponibilidad se vuelve a comprobar al enviar la solicitud, al proponer otra hora y al confirmar.
- Si se pierde la conexión con el calendario, se dejan de aceptar solicitudes y se avisa al productor. Es preferible a duplicar reservas.

### 5.3 Protección frente a ausencias

Las medidas se suman, de menor a mayor fricción:

1. **Email comprobado** y una sola solicitud pendiente, para que nadie bloquee la agenda.
2. **Aprobación del productor**, con el chat a un toque.
3. **Historial** de sesiones y ausencias a la vista.
4. **Señal opcional**, útil con clientes nuevos, sesiones largas o ausencias previas.
5. **Recordatorio con respuesta.** Si el cliente no contesta, la reserva no se cancela sola.

### 5.4 Cancelaciones

| Quién y cuándo | Señal | Hueco |
|---|---|---|
| Cliente, hasta 48 h antes | Se devuelve | Se libera |
| Cliente, con menos de 48 h | No puede cancelar desde la web. Si se lo pide al productor, este lo cancela y puede quedarse la señal | Se libera y se anota como tardía |
| Productor, en cualquier momento | Se devuelve | Se libera |
| Cliente que no se presenta | La conserva el productor | No aplica |

La devolución la hace el productor por el mismo medio de pago. El servicio se lo recuerda. Estas condiciones necesitan revisión legal **[por comprobar]**.

---

## 6. Casos comprobados

### Casos principales

| Caso | Qué ocurre | Final |
|---|---|---|
| **1. Confirmación directa** | Solicitud → aviso → *Confirmar* | Confirmada → Realizada |
| **2. Señal pagada** | *Pedir señal* → el cliente paga → *Señal recibida* | Confirmada |
| **3. Señal vencida** | Nadie marca el pago dentro del plazo. Se avisa al cliente | Caducada, hueco libre |
| **4. El productor no responde** | Al vencer, aviso al cliente y otros huecos para elegir | Caducada, hueco libre |
| **5. Dos clientes, mismo hueco** | Entra la primera solicitud enviada. El segundo ve que acaba de ocuparse y elige otro sin perder lo escrito | Solicitada / sin enviar |
| **6. Otra hora** | El bloqueo pasa al hueco nuevo, que debe estar al menos a 24 h. El cliente acepta, rechaza o deja vencer | Confirmada, Esperando señal, Cancelada o Caducada |
| **7. Cancelación tardía** | El cliente ve que pierde la señal antes de aceptar. Se avisa al productor | Cancelada, hueco libre |

### Casos límite

- **El cliente paga, pero el productor no lo marca.** Al pulsar *Ya he pagado*, la reserva deja de caducar por falta de pago y se avisa al productor. El hueco sigue bloqueado hasta 2 h antes de la sesión. Si nadie lo resuelve, caduca y se avisa al cliente de que debe hablar con el productor por el chat. Si el productor pulsa *No me ha llegado*, vuelve a contar el plazo de pago.
- **El pago llega con la reserva caducada.** Si el hueco sigue libre, el productor puede crear la reserva de nuevo desde la ficha. Si no, devuelve el dinero.
- **Reserva confirmada con menos de 72 h.** No se pide respuesta, porque el cliente acaba de comprometerse. Recibe un aviso simple 24 h antes, si todavía hay tiempo.
- **Reserva con señal y menos de 48 h.** No hay cancelación gratuita, y se indica antes de pagar.
- **Usuario de Instagram mal escrito.** El chat no se abre. El productor puede buscar la conversación original o escribir al email.

---

## 7. Textos

Los campos entre llaves se rellenan solos. El tono es cercano y el productor puede editarlos.

Al productor solo le llegan emails de solicitudes nuevas y de lo que haga el cliente: cancelar, rechazar otra hora o decir que ha pagado. Si permite descargar sus beats, también un resumen a las 20:00 los días que haya descargas. Además, el enlace para entrar y el aviso de que el calendario se ha desconectado.

**Respuesta automática de Instagram** (el productor escribe su enlace a mano)

> ¡Hola! Gracias por escribir 🎙️
> Si quieres sesión en el estudio, mira los huecos libres y haz tu solicitud aquí:
> [tu enlace]
> Te confirmo yo personalmente. Si es por otra cosa, cuéntame por aquí y te leo en cuanto pueda.

**Solicitud recibida · cliente**

> **Asunto: Solicitud enviada, pendiente de confirmar**
> Hola, {nombre}. {productor} ha recibido tu solicitud para el {fecha}, de {inicio} a {fin}.
> **Todavía no está confirmada.** Tendrás respuesta antes del {límite}.
> [Ver mi solicitud]

**Nueva solicitud · productor**

> **Asunto: {nombre} pide sesión el {fecha}, {inicio}-{fin}**
> {tipo} · @{instagram}
> "{descripción}"
> Responde antes del {límite} o el hueco se liberará.
> [Ver y responder]

**Reserva confirmada · cliente**

> **Asunto: Sesión confirmada el {fecha}**
> Nos vemos el {fecha}, de {inicio} a {fin}, en {dirección}.
> Si no puedes venir, avisa cuanto antes desde aquí: [Gestionar mi reserva]

**Petición de señal · cliente**

> **Asunto: Falta la señal para confirmar tu sesión**
> {productor} puede el {fecha}, de {inicio} a {fin}. Para confirmar la sesión, envía una señal de {importe} antes del {límite}.
> {instrucciones de pago}
> {condiciones de devolución}
> [Ya he pagado]

**Otra hora · cliente**

> **Asunto: {productor} te propone otra hora**
> Ese hueco no le va bien, pero puede el {fecha nueva}, de {inicio} a {fin}. Responde antes del {límite}.
> [Ver la propuesta]

**Recordatorio · cliente**

> **Asunto: ¿Sigue en pie la sesión del {día}?**
> Tienes sesión el {fecha}, de {inicio} a {fin}. Confirma que vienes para que el estudio esté preparado.
> {condiciones de cancelación}
> [Asistiré] [No puedo ir]

**Rechazada · cliente**

> **Asunto: No ha podido ser esta vez**
> {productor} no puede atender tu solicitud del {fecha}. {motivo}
> [Ver otros huecos]

**Caducada · cliente**

> **Asunto: Tu solicitud del {fecha} ha caducado**
> {causa} El hueco ha quedado libre. Puedes pedir otro o escribir a {productor} por Instagram.
> [Ver otros huecos]

**Pago por comprobar · productor**

> **Asunto: {nombre} dice que ha pagado la señal**
> Son {importe} por la sesión del {fecha}. Comprueba el cobro en tu cuenta y márcalo para confirmar.
> [Señal recibida] [No me ha llegado]

**Sesión cancelada · solo a quien no la cancela**

> **Asunto: Cancelada la sesión del {fecha}**
> {quién cancela} ha cancelado la sesión de {inicio} a {fin}. El hueco ha quedado libre.
> {qué ocurre con la señal}

**Condiciones de cancelación** (con los valores por defecto)

> Tu solicitud no es firme hasta que el estudio la confirme. Si se te pide una señal, se descuenta del precio final. Puedes cancelar hasta 48 horas antes y se te devolverá. Si cancelas más tarde o no te presentas, el estudio puede quedársela. Si cancela el estudio, se te devolverá siempre.

---

## 8. Decisiones técnicas

| Tema | Decisión | Motivo |
|---|---|---|
| **Respuesta en Instagram** | La automática nativa de Meta | Es gratuita y basta para enviar un enlace. Con la API, atender cuentas de terceros exige [revisión de la app](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/app-review/apps-for-other-businesses) |
| **Avisos** | Email, más el evento en el calendario del productor | La [API de Instagram](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api) da 24 h para contestar desde el último mensaje del cliente. No sirve para recordatorios |
| **Contacto** | Enlace al chat de Instagram | Mantiene la conversación donde empezó |
| **Calendario** | Google Calendar | El productor lo usa, y mira Gmail a diario |
| **Señal** | Fuera del servicio | Evita pasarela, comisiones y devoluciones |

---

## 9. Riesgos

1. **Ya existen alternativas.** Cal.com ofrece [confirmación manual](https://cal.com/docs/how-to-guides/how-to-set-up-requires-confirmation), calendario y [cargo por ausencia](https://cal.com/features/no-show-fees) con tarjeta. Lo propio se justifica si aportan valor la señal sin tarjeta y con caducidad, el paso directo al chat y la ficha del proyecto musical.
2. **Necesidades sin contrastar.** La definición se apoya en supuestos. Ya sabemos que el productor usa Google Calendar y mira Gmail a diario. El más delicado que queda es que sus clientes acepten salir de Instagram para rellenar un formulario.
3. **Puede dar más trabajo del que quita.** Compensa si hay muchas peticiones de gente nueva, vaivén para cuadrar horas o ausencias. Con pocos clientes y casi todos habituales, el chat y el calendario bastan. Responder a una solicitud debe costar un toque desde el móvil; si cuesta más, el productor volverá al chat.
4. **La respuesta automática puede no llegar a todos.** Puede no saltar en conversaciones ya abiertas, y sí saltar con amistades **[por comprobar]**. Alternativas: enlace en la bio y respuesta guardada.
5. **Verificación de Google.** Una app pública con permisos sensibles debe [pasar una revisión](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification). En modo de pruebas hay un [límite de 100 usuarios y el acceso caduca a los 7 días](https://support.google.com/cloud/answer/15549945).
6. **Datos personales.** Se guardan contactos e historial de ausencias. El cliente debe saberlo, y hay que definir responsables, plazos y borrado.

### Por comprobar antes de construir

- [ ] Comportamiento de la [respuesta automática](https://sleekflow.io/blog/instagram-auto-reply) en la cuenta real, que debe ser profesional: conversaciones nuevas, antiguas, y enlaces.
- [ ] Enlace que abre directamente el chat con un cliente, en iPhone y Android. Si falla, se enlaza a su perfil.
- [ ] Clasificación de los permisos concretos de Google Calendar.
- [ ] Revisión legal de la señal, la cancelación y la privacidad.

---

## 10. Métricas

| Métrica | Qué indica |
|---|---|
| Solicitudes que acaban confirmadas | Si llegan clientes adecuados |
| Tiempo desde la solicitud hasta la confirmación | Si se gana rapidez |
| Solicitudes caducadas sin respuesta del productor | Si los avisos funcionan. Es la primera señal de alarma |
| Ausencias sobre sesiones confirmadas, con y sin señal | Si la protección sirve |
| Visitas a la página que acaban en solicitud | Si el formulario frena a los clientes |

No hay datos previos del productor, así que el primer mes de uso servirá como punto de partida.

---

## 11. Decisión tomada

Se empezó como una **herramienta propia para un solo productor**. Desde el 14 de diciembre de 2026 sirve para varios, cada uno con su página y sus datos. La primera versión funciona en local, con calendario y email simulados. Instrucciones y pasos para publicarla: [README](../README.md).

Consecuencias:
- Si más adelante entran otros estudios, habrá que rehacer parte de los datos y del acceso.
- La conexión con Google Calendar funciona con una cuenta real ([cómo se hace](conectar-google-calendar.md)). No sirve para reservas reales hasta enviar emails de verdad y publicarla.
