# La parte legal: resumen para decidir (16 dic 2026)

*No soy abogado. Esto es un mapa para que elijas con criterio, no un asesoramiento.*

## En una frase

Los tres textos que ya hay (`/condiciones`, `/privacidad` y `/[estudio]/privacidad`) cubren la mayor parte de lo que pide la ley. Faltan unas piezas concretas y conviene arreglarlas **antes de que los artistas entren de verdad en enero**. No hace falta abogado para eso.

## Qué textos hay y para quién

| Texto | Lo lee | Para qué sirve |
|---|---|---|
| `/condiciones` | El productor, al darse de alta | Condiciones del servicio y **contrato de encargo** (art. 28 del RGPD) |
| `/privacidad` | El productor, y Google al verificar | Qué datos tuyos y de Google se usan |
| `/[estudio]/privacidad` | El artista, al pedir hora | Informarle (art. 13 del RGPD). El responsable es el productor |

El reparto es correcto: el productor es **responsable** de los datos de sus artistas y tú eres el **encargado**. De los datos de los productores, el responsable eres tú.

## Qué está bien

- **Contrato de encargo** (`/condiciones`, «Los datos de tus clientes»): ya tiene casi todo lo que pide el art. 28. Dice para qué se usan los datos, cuáles son, quién los ve y con qué deber de no contarlo, cómo se protegen, quién más interviene, qué pasa si hay un problema de seguridad, cómo se atienden los derechos y qué pasa al cerrar.
- **Señal y cobros:** «las sesiones, los cobros, las señales y las devoluciones son cosa tuya». DPStudio no toca el dinero.
- **Google, «uso limitado»:** la frase que pide la verificación **ya está** en `/privacidad`. El plan la daba por pendiente.
- **Cookies:** solo hay técnicas, así que no hace falta banner.
- **Lo que prometen los textos existe en la web:**
  - El productor puede descargar sus datos y cerrar el estudio desde Ajustes.
  - Los clientes se borran solos a los 12 meses de su última sesión o descarga de un beat (`limpiar` en `tareas.ts`).
  - Las horas ocupadas no se guardan.

## Qué falta o no cuadra

| # | Qué | Dónde | Peso |
|---|---|---|---|
| 1 | **Cloudflare no aparece** en ninguna lista de quién interviene, y está delante de Render y ve la IP de todos | Las tres páginas | Alto: es un encargado sin nombrar |
| 2 | **No se dice la base legal**: por qué se pueden usar los datos. Para el artista es su solicitud (medidas precontractuales); para el historial de ausencias, el interés legítimo del productor; para el productor, el contrato | `/[estudio]/privacidad` y `/privacidad` | Alto: el art. 13 lo exige |
| 3 | Al artista solo se le habla de copia, corrección y borrado. Faltan **oposición, limitación y portabilidad** | `/[estudio]/privacidad` | Medio |
| 4 | El artista ve los proveedores y que los datos van fuera de Europa **solo en la beta** (`esBeta()`), y la frase de transferencias está solo en `/privacidad` | `/[estudio]/privacidad` | Bajo: basta con mantener el enlace a `/privacidad` y añadir Cloudflare |
| 5 | **Borrar a un solo artista**: los textos prometen ayudar, pero hoy solo lo puedes hacer tú a mano en la base de datos. Lo resuelve 2.2, que ya está en el plan | `/condiciones` | Medio: se cumple, pero a mano |
| 6 | **Quién lo lleva (LSSI):** el nombre y el email salen de las variables `TITULAR` y `EMAIL_CONTACTO` de Render. Si faltan, pone «la persona que te ha invitado». Hay que comprobar en Render que están puestas | Las tres páginas | Medio |
| 7 | **Menores:** un artista puede tener menos de 14 años. Bastaría con una frase: «si tienes menos de 14 años, pídelo con tu madre, padre o tutor» | `/[estudio]/privacidad` | Bajo, pero en música pasa |
| 8 | **Registro de actividades:** no existe. Facilita RGPD lo genera. Es un documento tuyo, **no va en el repositorio público** | — | Bajo |
| 9 | Los textos dicen «productores musicales». Si entra Guille, que es filmmaker, habría que cambiarlo | Las tres páginas | Depende de Guille |
| 10 | El comentario de `condiciones/page.tsx` dice que lo tiene que revisar un profesional. Ya no es el plan | Código | Trivial |

## Opciones

| Opción | Coste | Qué te pide | Qué consigues |
|---|---|---|---|
| **A. Facilita RGPD + mis arreglos** | 0 € | Una tarde: rellenas Facilita RGPD en aepd.es (unos 20 min), comparas lo que da con los textos y yo cambio lo de la tabla | Textos completos según la AEPD, un registro de actividades y el contrato contrastado |
| **B. A + una segunda mirada** | 0 € | Lo mismo, y pasárselo a alguien con formación legal | Lo mismo, revisado por alguien que sabe |
| **D. Dejarlo como está** | 0 € | Nada | Siguen faltando Cloudflare y la base legal, y Google podría pedirlo al verificar |

**Mi recomendación: la A**, y la B si aparece alguien. Lo de la tabla son cambios de texto. Encajan como «arreglos» de la beta y es mejor tenerlos antes de que los artistas entren en enero.

## La opción A, paso a paso (elegida el 16 dic)

1. **Hecho:** los puntos 1, 2, 3, 4, 7 y 10. Se nombra a Cloudflare, se explica la base legal, se añaden los derechos de oposición y limitación, la frase de los menores y que el encargado solo sigue las instrucciones del productor.
2. **Te toca:** rellenar Facilita RGPD en aepd.es y guardar lo que te dé (registro y cláusulas) **fuera del repositorio**. Después lo comparamos con los textos.
3. **Te toca:** comprobar `TITULAR` y `EMAIL_CONTACTO` en Render (punto 6).
4. **Espera a Guille** (punto 9). Si entra, se cambia «productores musicales» en los 6 sitios del código donde aparece.
5. **Publicado el 17 dic:** `VERSION_CONDICIONES` es `2026-12-17`. Solo la ven quienes se dan de alta: a los productores que ya están no se les vuelve a pedir que acepten. Por eso, como prometen las condiciones, se les avisa antes por mensaje. Si Guille obliga a cambiar los textos, se repite el aviso.
6. El punto 5 se queda en 2.2, en enero.
7. **Con las descargas de beats**, `VERSION_CONDICIONES` pasa a `2026-12-20`: el encargo incluye saber quién descarga cada beat. Se avisa a los productores por mensaje **antes** de publicarlo.
