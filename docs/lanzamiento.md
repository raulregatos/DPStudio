# Lanzamiento: de un productor a varios

Escrito el 13 de diciembre de 2026. **Nada de esto está construido.** Se decide al acabar la prueba.

## ¿Es viable?

**Sí, técnicamente.** Las reservas, los plazos, los avisos y el calendario ya sirven para cualquier productor. Lo que impide tener varios es que todo supone un único estudio:

| Hoy | Dónde está |
|---|---|
| Una sola fila de ajustes y una sola foto | `src/db/esquema.ts` (`ajustes`, `portada`) |
| Los clientes, las sesiones y las reservas no dicen de qué estudio son | `src/db/esquema.ts` |
| La regla que impide dobles reservas vale para toda la base de datos | `src/db/migraciones/0001_sin_solapes.sql` |
| Un solo permiso de Google y una sola clave para los enlaces | tabla `entorno` |
| Un solo email puede entrar al panel | `src/servicios/acceso.ts` |
| La página del cliente está en la raíz de la web | `src/app/page.tsx` |

## Durante la prueba: un productor más

Como copia aparte: mismo código, otra dirección, otra base de datos y su propio calendario. Los pasos están en [beta.md](beta.md#otro-productor).

Con un tercero este método ya no compensa: el plan gratuito de Supabase admite dos proyectos, y cada copia hay que montarla a mano.

## Antes de construir: ¿merece la pena?

Seguir solo si, al acabar la prueba:

- Los dos productores la usan sin ayuda.
- Les ahorra mensajes. Preguntarles cuántos enviaban antes por sesión y cuántos ahora.
- **Al menos uno dice que pagaría**, y cuánto.

Si no se cumple, se queda como herramienta para ellos. No se pierde nada.

## Fases

| Fase | Qué se hace | Está lista cuando… | Esfuerzo |
|---|---|---|---|
| **A. Base para varios** | Cada dato pertenece a un estudio. Cada uno tiene su dirección: `dominio.com/mantotheplug` | Las dos copias funcionan juntas en una sola web, con sus datos | Grande |
| **B. Alta sin ayuda** | Registro con email, elegir dirección y la «Puesta en marcha» que ya existe | Alguien que no la conoce la configura solo en 10 minutos | Medio |
| **C. Requisitos** | Dominio, emails desde ese dominio, verificación de Google y textos legales | Google muestra la aplicación como verificada | Medio, con esperas |
| **D. Cobro** | Prueba gratuita y cuota mensual con Stripe | Se puede pagar, cambiar la tarjeta y darse de baja sin escribirte | Medio |
| **E. Apertura** | Primero 5 o 10 productores invitados. Abierto a todos tras un mes sin incidencias | | Pequeño |

A y B pueden ir seguidas. C conviene empezarla a la vez que A, por las esperas.

### A. Cómo se evita mezclar datos

Es lo más delicado: un fallo aquí enseñaría los clientes de uno a otro.

- El estudio va en todas las tablas y en todas las consultas. Sale siempre de la dirección o de la sesión, nunca de lo que envía el navegador.
- La regla de dobles reservas pasa a ser por estudio. Necesita la extensión `btree_gist` de Postgres. El programa que hace de base de datos en las pruebas la incluye; en Supabase hay que comprobarlo.
- Los límites de códigos por email pasan a ser por estudio, para que uno no deje sin códigos a los demás.
- Habrá pruebas que intenten leer y cambiar cada cosa de un estudio desde otro.
- Las tareas periódicas van estudio por estudio: si falla el calendario de uno, los demás siguen.

La dirección va detrás de la barra (`dominio.com/estudio`) y no delante (`estudio.dominio.com`), porque Google pide registrar cada dirección de vuelta y así basta con una.

### C. Google

La web pide un permiso que Google clasifica como sensible: ver y editar los eventos del calendario.

- Sin verificar, admite [100 personas en total](https://support.google.com/cloud/answer/7454865), para siempre, y enseña un aviso de «aplicación no verificada».
- Para [verificarla](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) pide dominio propio, una página que explique qué hace, política de privacidad en ese mismo dominio y un vídeo. Google habla de [unos 10 días laborables](https://support.google.com/cloud/answer/13463817).
- Los emails dejan de salir por Gmail, que limita los envíos y exige otro permiso. Con un servicio como [Resend](https://resend.com/pricing) salen del dominio propio, con el nombre de cada estudio y las respuestas a su email.

### C. Legal, con un profesional

- Cada productor responde de los datos de sus clientes, y tú los tratas por encargo suyo. Hace falta un contrato que lo diga y la lista de empresas que intervienen: Render, Supabase, Google y el servicio de emails.
- Condiciones del servicio, aviso legal y política de privacidad.
- Alta para facturar, con su IVA.
- Qué pasa con los datos cuando un productor se va: descargarlos y borrarlos.

### D. Si alguien deja de pagar

No entran solicitudes nuevas, pero las sesiones ya confirmadas siguen en pie, con sus avisos. No se borra nada hasta pasado un plazo anunciado.

## Números orientativos

Consultados el 13 de diciembre de 2026. Hay que volver a mirarlos antes de decidir.

| Concepto | Al mes |
|---|---|
| [Render](https://render.com/pricing), el plan de pago más pequeño | 7 $ |
| [Supabase Pro](https://supabase.com/pricing), con copias diarias | 25 $ |
| [Resend](https://resend.com/pricing): gratis hasta 100 emails al día | 0 – 20 $ |
| Dominio | 1 – 2 $ |
| **Total** | **33 – 54 $** |

Con **unos 12 € al mes** por productor, entre 4 y 6 cubren los servicios. No cuenta impuestos, la comisión de Stripe ni tu tiempo. El precio es una suposición: hay que preguntárselo a los dos de la prueba.

Como referencia, sin confirmar en sus webs: las agendas generales rondan los 16 $ al mes y los programas para estudios, entre 25 $ y 49 €.

## Riesgos

| Riesgo | Qué hacer |
|---|---|
| **No hay suficientes productores que lo prefieran a Instagram** | No construir nada hasta tener el sí de los dos de la prueba |
| El soporte se come tu tiempo | La puesta en marcha tiene que bastar sin llamarte. Medirlo con los primeros 10 |
| Una caída afecta a todos a la vez | Alojamiento de pago, copias diarias y un aviso automático si la web no responde |
| Google tarda o pide cambios | Empezar la verificación pronto. Mientras, caben 100 personas |
| Mezclar datos entre estudios | Las pruebas de la fase A, y una revisión aparte antes de abrir |
