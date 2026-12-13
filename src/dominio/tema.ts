export type Tema = "claro" | "oscuro";
export const COOKIE_TEMA = "tema";
/** El color de la barra del navegador en el móvil. Igual que el papel en globals.css. */
export const COLOR_BARRA: Record<Tema, string> = { claro: "#ffffff", oscuro: "#121212" };
