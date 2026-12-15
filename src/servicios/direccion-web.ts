/** La dirección pública de la web, sin barra al final. Render dice la suya; en el equipo, localhost. */
export const direccionWeb = () => (process.env.URL_BASE || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT ?? 3000}`).replace(/\/$/, "");
