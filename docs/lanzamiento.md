# Abrir la web a más productores

Actualizado el 14 de diciembre de 2026. Lo técnico está construido: varios estudios, entrada con Google, invitaciones, administración, copias y cierre de cuenta. El cambio de la web publicada está en [cambio.md](cambio.md).

## Qué falta para abrir del todo

| Qué | Quién | Cuándo |
|---|---|---|
| La [primera beta](primera-beta.md) con Manto y Mayo, sin fallos graves | Ellos | Hasta el 31 de enero |
| Verificación de Google | Tú, con [estos pasos](cambio.md#6-pedir-la-verificación-a-google) | Aparcada: antes de invitar a productores desconocidos |
| Revisión legal de condiciones, contrato de datos y privacidad | Un profesional | Antes de pasar de gente de confianza |
| Decidir si se abre sin invitación | Tú | Al final |

## ¿Merece la pena?

Antes de invitar a más gente, pregunta a los dos:

- ¿La usas sin ayuda?
- ¿Cuántos mensajes enviabas antes por sesión, y cuántos ahora?
- **¿Pagarías por ella? ¿Cuánto?**

Si no les ahorra tiempo, se queda como herramienta para ellos. No se pierde nada.

## Hasta dónde llegan los 0 €

Medido en un ordenador, con 50 estudios y 2.000 reservas inventadas:

| | Uso | Límite gratuito |
|---|---|---|
| Memoria | 179 MB | 512 MB |
| Base de datos | 11 MB | 500 MB |
| Revisión periódica de todos los calendarios | 0,4 s, más lo que tarde Google | Cada 5 minutos |
| Primera visita de un cliente | Unos 550 KB con la foto | 5 GB al mes, unas 9.000 visitas |
| Emails por reserva | 5 | 500 al día, unas 80 reservas |

**El primer tope serán los emails o las visitas**, no el número de estudios. `/admin` enseña los emails.

## Cuando haya que pagar

Precios consultados el 13 de diciembre de 2026. Míralos otra vez antes de decidir.

| Señal | Qué hacer | Coste |
|---|---|---|
| Más de 400 emails al día, o llegan a correo no deseado | Dominio propio y un servicio como [Resend](https://resend.com/pricing) | 10-15 € al año. Gratis hasta 100 emails al día; después, 20 $ al mes |
| La web se reinicia o se queda sin visitas | [Render](https://render.com/pricing) de pago | 7 $ al mes |
| Perder un día de datos sería grave | [Supabase Pro](https://supabase.com/pricing), con copias diarias propias | 25 $ al mes |

Con todo, unos 52 $ al mes. Con una cuota de unos 12 €, entre 4 y 6 productores lo cubren, sin contar impuestos, comisiones ni tu tiempo. El precio es una suposición.

**Cobrar obliga a darte de alta y a facturar**, aunque sean pocos. Habría que añadir el pago (Stripe) y qué pasa si alguien deja de pagar: no entran solicitudes nuevas, pero las sesiones confirmadas siguen y no se borra nada hasta un plazo anunciado.

## Riesgos

| Riesgo | Qué se ha hecho, o qué hacer |
|---|---|
| **Que un productor vea datos de otro** | Cada consulta dice de qué estudio es, la base de datos impide cruzarlos y las pruebas intentan colarse |
| Pocos productores lo prefieren a Instagram | Preguntar antes de seguir construyendo |
| El soporte se come tu tiempo | La puesta en marcha tiene que bastar sin llamarte. Medirlo con el segundo productor |
| Una caída afecta a todos a la vez | Volver a la versión anterior en Render, y una copia cada 6 horas |
| Gmail bloquea la cuenta por enviar mucho | Topes por persona, por conexión y por estudio, y aviso a los 400 |
