# Conectar Google Calendar

Son unos 10 minutos y se hace una vez. Hazlo con **tu cuenta de Google**, que será la dueña de la conexión. El productor solo tendrá que aceptar el permiso con la suya.

Los nombres de los menús pueden variar un poco, porque Google los cambia a menudo.

## 1. Crear el proyecto y activar el calendario

1. Abre la [biblioteca de APIs de Google](https://console.developers.google.com/apis/library).
2. Crea un proyecto nuevo, por ejemplo «Reservas estudio».
3. Busca **Google Calendar API** y pulsa **Habilitar**.

## 2. Configurar la pantalla de permiso

1. Abre [Branding](https://console.developers.google.com/auth/branding) y pulsa **Comenzar**.
2. Pon un nombre, por ejemplo «Reservas estudio», y tu email.
3. En público, elige **Externo**.
4. Pon tu email de contacto, acepta la política y pulsa **Crear**.
5. Abre [Público](https://console.developers.google.com/auth/audience). En **Usuarios de prueba**, añade tu email y el Gmail del productor. Quien no esté en la lista no podrá conectar.
6. Abre [Acceso a los datos](https://console.developers.google.com/auth/scopes), pulsa **Añadir o quitar permisos**, añade estos dos y guarda:

   ```
   https://www.googleapis.com/auth/calendar.freebusy
   https://www.googleapis.com/auth/calendar.app.created
   ```

## 3. Crear las credenciales

1. Abre [Clientes](https://console.developers.google.com/auth/clients) y pulsa **Crear cliente**.
2. Tipo: **Aplicación web**.
3. En **URI de redireccionamiento autorizados**, añade estas dos direcciones, letra por letra. La primera es para conectar el calendario y la segunda, para entrar con Google:

   ```
   http://localhost:3000/panel/calendario/vuelta
   http://localhost:3000/entrar/vuelta
   ```

4. Pulsa **Crear**. Copia en ese momento el **ID de cliente** y el **secreto**: Google no vuelve a enseñar el secreto.

## 4. Ponerlas en la herramienta

1. Abre el archivo `.env.local` de la carpeta del proyecto. Si no existe, copia `.env.example` con ese nombre.
2. Pega los dos valores detrás del signo igual y guarda:

   ```
   GOOGLE_CLIENT_ID=
   GOOGLE_CLIENT_SECRET=
   ```

3. Reinicia la herramienta: párala y vuelve a ejecutar `pnpm dev`.

No compartas ese archivo ni pegues el secreto en un chat. Git ya lo ignora.

## 5. Conectar

1. En `/dev`, pulsa **Vaciar los datos de prueba**, para que las sesiones inventadas no acaben en un calendario de verdad.
2. En **Panel > Ajustes > Google Calendar**, pulsa **Conectar Google Calendar**.
3. Elige la cuenta. Prueba primero con la tuya y, cuando funcione, desconecta y hazlo con la del productor.
4. Google avisará de que la aplicación no está verificada. Es normal, porque es tuya y está en pruebas.

## Qué comprobar la primera vez

La conexión está probada contra una imitación de Google, no contra el de verdad. Antes de fiarte:

- [ ] Un evento «Ocupado» de tu calendario quita ese hueco en la página del cliente.
- [ ] Un evento «Disponible» no lo quita.
- [ ] Aparece un calendario nuevo, «Sesiones», y al pedir una sesión se apunta ahí como «PENDIENTE».
- [ ] Al confirmarla, desaparece la palabra «PENDIENTE».
- [ ] Al cancelarla, el evento se borra.
- [ ] Si borras el evento en Google, en menos de un minuto llega el aviso al buzón de `/dev`, y «Devolverlo a su sitio» lo recupera.

## Qué debes saber

- **Caduca a los 7 días.** Mientras el proyecto de Google esté en pruebas, el permiso dura una semana. Después hay que pulsar «Volver a conectar». Se resuelve al publicar la herramienta.
- **Solo cuentan el calendario principal** de la cuenta y el de «Sesiones». Lo que el productor apunte en otro calendario no quita huecos.
- **Qué puede hacer la herramienta:** saber a qué horas está ocupado, sin ver con qué, y crear y cambiar el calendario «Sesiones». No puede leer sus eventos ni el correo. El permiso se guarda cifrado.
- **Para quitarlo**, usa «Desconectar» en Ajustes, o la página de [conexiones de tu cuenta de Google](https://myaccount.google.com/connections).
- **Si Google falla**, la página del cliente deja de ofrecer huecos hasta que se recupere. Es preferible a duplicar reservas.

## Si algo no va

| Mensaje | Qué hacer |
|---|---|
| `redirect_uri_mismatch` | La dirección del paso 3 no coincide. Revisa que empiece por `http` y no termine en barra |
| `access_denied` antes de poder aceptar | Esa cuenta no está en **Usuarios de prueba** |
| «Faltan las credenciales de Google» | Revisa `.env.local` y reinicia `pnpm dev` |
| «Faltan permisos del calendario» | En la pantalla de Google, deja marcadas las dos casillas |
