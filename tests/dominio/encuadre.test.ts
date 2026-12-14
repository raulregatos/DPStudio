import { describe, expect, it } from "vitest";
import { recortar } from "@/dominio/encuadre";

describe("encuadre de la portada", () => {
  it("de una foto alta coge todo el ancho, y de una ancha toda la altura", () => {
    expect(recortar(1500, 2400, { x: 750, y: 1200, zoom: 1 })).toMatchObject({ izquierda: 0, arriba: 800, ancho: 1500, alto: 800 });
    expect(recortar(3000, 800, { x: 1500, y: 400, zoom: 1 })).toMatchObject({ izquierda: 750, arriba: 0, ancho: 1500, alto: 800 });
  });
  it("nunca se sale de la foto", () => {
    expect(recortar(1500, 2400, { x: -900, y: 9000, zoom: 1 })).toMatchObject({ izquierda: 0, arriba: 1600, encuadre: { x: 750, y: 2000 } });
    expect(recortar(1500, 2400, { x: 0, y: 0, zoom: 9 })).toMatchObject({ izquierda: 0, arriba: 0, ancho: 500, encuadre: { zoom: 3 } });
    expect(recortar(1500, 2400, { x: 750, y: 1200, zoom: 0.2 }).ancho).toBe(1500);
  });
});
