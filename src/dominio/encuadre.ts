/** El formato de la foto de portada. Es el mismo de .portada-foto en globals.css. */
export const ANCHO_PORTADA = 15;
export const ALTO_PORTADA = 8;
export const MAX_ZOOM = 3;

/** El centro, en píxeles de la foto, y cuánto se acerca. Con zoom 1 entra todo lo que cabe. */
export interface Encuadre {
  x: number;
  y: number;
  zoom: number;
}
const entre = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** El trozo de foto que se ve. Nunca se sale de ella: devuelve también el encuadre ya corregido. */
export function recortar(anchoFoto: number, altoFoto: number, e: Encuadre) {
  const zoom = entre(e.zoom, 1, MAX_ZOOM);
  const ancho = Math.min(anchoFoto, (altoFoto * ANCHO_PORTADA) / ALTO_PORTADA) / zoom;
  const alto = (ancho * ALTO_PORTADA) / ANCHO_PORTADA;
  const x = entre(e.x, ancho / 2, anchoFoto - ancho / 2);
  const y = entre(e.y, alto / 2, altoFoto - alto / 2);
  return { izquierda: x - ancho / 2, arriba: y - alto / 2, ancho, alto, encuadre: { x, y, zoom } };
}
