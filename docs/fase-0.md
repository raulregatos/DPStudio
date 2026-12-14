# Fase 0: qué acepta Google

Son unos 20 minutos, con la cuenta secundaria, que es la dueña del proyecto de Google. No cambia nada de lo que ve Manto.

## 1. Demostrar que la web es tuya

1. Abre [Search Console](https://search.google.com/search-console) y pulsa **Añadir propiedad**.
2. Elige **Prefijo de la URL** (no «Dominio») y escribe `https://dpstudio.onrender.com`.
3. En **Otros métodos de verificación**, abre **Etiqueta HTML**. Verás algo así:

   ```html
   <meta name="google-site-verification" content="abc123…" />
   ```

4. Copia solo lo que va entre comillas después de `content=`. No es secreto.
5. En [Render](https://dashboard.render.com), abre **dpstudio > Environment**, añade la variable `GOOGLE_VERIFICACION` con ese valor y guarda. La web se reinicia sola en un par de minutos.
6. Vuelve a Search Console y pulsa **Verificar**.

**Anota:** ¿lo ha verificado? No borres la variable después, porque Google lo vuelve a comprobar de vez en cuando.

## 2. Ver si Google acepta la dirección gratuita

1. Abre [Información de marca](https://console.cloud.google.com/auth/branding) en el proyecto de la web.
2. Mira **Dominios autorizados**. Tiene que estar `dpstudio.onrender.com`. Si no está, añádelo y guarda.

**Anota:** ¿está o te deja añadirlo? Si sale un error, copia el texto.

## 3. Ver cómo clasifica los permisos del calendario

1. Abre [Acceso a los datos](https://console.cloud.google.com/auth/scopes) y pulsa **Añadir o quitar permisos**.
2. Al final hay un cuadro para añadirlos a mano. Pega estos dos y pulsa **Añadir a la tabla** y **Actualizar**:

   ```
   https://www.googleapis.com/auth/calendar.freebusy
   https://www.googleapis.com/auth/calendar.app.created
   ```

3. Google los reparte en tres listas: no sensibles, sensibles y restringidos.
4. Guarda. **No quites el que ya estaba** (`calendar.events.owned`): la web de Manto lo usa hasta el cambio.

**Anota:** ¿en qué lista ha puesto cada uno?

## 4. Dejar lista la entrada con Google

En [Clientes](https://console.cloud.google.com/auth/clients), abre el de la web y añade estas direcciones de vuelta, sin borrar las que hay:

```
https://dpstudio.onrender.com/entrar/vuelta
http://localhost:3000/entrar/vuelta
```

**No pidas todavía la verificación a Google.** Antes tienen que estar publicadas la portada y las condiciones.

## Qué decide esto

| Resultado | Qué hacemos |
|---|---|
| Verificada y dominio aceptado | Seguimos a 0 € |
| Google no acepta la dirección | Dominio propio, o seguir con 100 personas como mucho y el aviso de «no verificada» |
| Algún permiso sale como «restringido» | Me lo dices antes de seguir: exigiría una revisión de pago |
| Ninguno sale como «sensible» | Mejor aún: sin vídeo, sin tope de 100 y sin aviso |
