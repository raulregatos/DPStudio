# Sesión de prueba con el productor

La herramienta corre en tu ordenador. Mientras dura la sesión, los demás entran desde su móvil con un código QR y reciben emails de verdad. No cuesta nada y no hace falta dominio.

Tu ordenador tiene que estar encendido, enchufado, con internet y **sin suspenderse**.

## Antes de la sesión

Unos 30 minutos. Se hace una vez.

### 1. Emails

1. Crea una contraseña en [Contraseñas de aplicación de Google](https://myaccount.google.com/apppasswords). Hace falta tener activada la verificación en dos pasos.
2. Abre `.env.local` y añade estas dos líneas, con tu Gmail y la contraseña de 16 letras:

   ```
   GMAIL_USUARIO=
   GMAIL_CLAVE=
   ```

Quien pruebe verá esa dirección como remitente. Si no quieres que sea la tuya, usa otra cuenta de Gmail. No pegues la contraseña en un chat.

### 2. Enlace temporal

```powershell
winget install --id Cloudflare.cloudflared
```

### 3. Permiso para su calendario

En tu proyecto de Google, abre [Público](https://console.developers.google.com/auth/audience) y añade el Gmail del productor en **Usuarios de prueba**.

### 4. Ajustes

Con `pnpm dev`, en http://localhost:3000/panel/ajustes:

- [ ] Email del productor, que es donde recibirá las solicitudes. Se cambia con un código, que en tu equipo aparece en `/dev`.
- [ ] Instagram, dirección y horario reales.
- [ ] Cómo enviar la señal. **No dejes el Bizum de ejemplo**: alguien podría enviar dinero a ese número.
- [ ] Precios. Si los dejas en blanco, no se enseñan.

### 5. Ensaya tú solo

Con tu propio calendario conectado y tu email como email del estudio:

1. Cierra `pnpm dev` con Ctrl+C y ejecuta:

   ```powershell
   pnpm prototipo
   ```

2. Escanea el código QR con tu móvil, pide una sesión y arrástrala con el dedo.
3. Confírmala desde el email. Mira si ha llegado a spam.

Después, vuelve a poner el email del productor.

## El día de la sesión

### 1. Conecta su calendario (5 min)

En tu ordenador, con `pnpm dev`:

1. En http://localhost:3000/dev, pulsa **Vaciar los datos de prueba**. También borra de tu calendario las sesiones del ensayo. Vuelve a entrar en el panel: el enlace sale en esa misma página.
2. En Ajustes, desconecta tu calendario y pulsa **Conectar Google Calendar**.
3. El productor escribe su cuenta y acepta. Google avisará de que la aplicación no está verificada: es normal, porque es tuya.

Si está a distancia, no puede dar este permiso desde su casa. En ese caso, haz la sesión con tu calendario.

### 2. Arranca

Cierra `pnpm dev` y ejecuta `pnpm prototipo`. Comparte el QR o la dirección. Cambia cada vez que arrancas, y los enlaces de los emails anteriores dejan de funcionar: no lo cierres a mitad.

### 3. Prueba (45 min)

Tú miras y apuntas. **No ayudes salvo que se atasquen.** Donde duden es lo que hay que arreglar.

| | Quién | Qué se le pide |
|---|---|---|
| 1 | Cliente A | «Pide dos horas de grabación para esta semana» |
| 2 | Productor | Responder desde su móvil, como lo haría un día normal |
| 3 | Productor | Apuntar algo en su Google Calendar. ¿Desaparece el hueco de la web? |
| 4 | Clientes B y C | Pedir el mismo hueco a la vez |
| 5 | Productor | Proponer otra hora a uno. Cuando pida otra persona, pedirle señal |
| 6 | Cliente A | Cancelar |

Apunta:

- Minutos desde que abren la web hasta que envían la solicitud.
- Dónde se paran y qué preguntan en voz alta.
- Qué hace el productor sin que se lo expliques.

### 4. Pregunta al productor

- ¿Usarías esto mañana? ¿Qué te lo impediría?
- ¿Qué seguirías hablando por Instagram?
- ¿Pedirías señal siempre, a veces o nunca?
- ¿Te valen el horario, la antelación de 24 h y las 24 h para responder?
- ¿Enseñarías los precios?

### 5. Recoge (5 min)

1. Cierra `pnpm prototipo` con Ctrl+C. La dirección deja de funcionar.
2. Con `pnpm dev`, pulsa **Vaciar los datos de prueba** en `/dev`. Borra los datos de quienes han probado y quita las sesiones del calendario del productor. Las que ya hayan pasado se quedan en su calendario.
3. En Ajustes, desconecta su calendario. Para entrar, pide un enlace con el email del estudio: aparece en `/dev`.
4. Si no vas a repetir, borra la contraseña de aplicación en tu cuenta de Google.

**Lo que no se ve en una sesión:** los recordatorios, que salen 72 h antes, y los plazos que caducan. Puedes enseñarlos con el reloj de `/dev`, con `pnpm dev` y sin su calendario conectado.

## Si algo no va

| Qué pasa | Qué hacer |
|---|---|
| «El puerto 3000 está en uso» | `pnpm dev` sigue abierto. Ciérralo con Ctrl+C |
| No llega el código | Mirar en spam. Si tampoco llega a otros, la ventana de `pnpm prototipo` dice el motivo |
| «Invalid login» en esa ventana | La contraseña de aplicación no es correcta, o `GMAIL_USUARIO` no es la cuenta que la creó |
| «Se han pedido demasiados códigos» | Son 5 por email y 30 en total cada hora. Esperar o usar otro email |
| Alguien no puede pedir una segunda sesión | Cada persona puede tener una sola solicitud sin responder |
| El productor pide entrar y no le llega el enlace | El email del estudio en Ajustes no es el suyo |
| La dirección deja de funcionar | El ordenador se ha suspendido o ha perdido internet. Vuelve a arrancar y comparte la nueva |
| `access_denied` al conectar el calendario | Falta añadir su Gmail en **Usuarios de prueba** |
