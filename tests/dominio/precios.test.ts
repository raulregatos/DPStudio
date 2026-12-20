import { describe, expect, it } from "vitest";
import { enFrase, minimoDeSesion, precioReserva, precioSesion, precioTotal, sesionConExtras, tarifaCorta } from "@/dominio/precios";

const POR_HORA = { precioHora: 2000, horasIncluidas: null, precioBloque: null };
/** Como Manto: 50 € las 2 primeras horas y 15 € cada hora más. */
const BLOQUE = { precioHora: 1500, horasIncluidas: 2, precioBloque: 5000 };
const SIN_PRECIO = { precioHora: null, horasIncluidas: null, precioBloque: null };
const MEZCLA = { nombre: "Mezcla y máster", precio: 5000 };

describe("precio de una sesión", () => {
  it("por hora, cada hora", () => {
    expect(precioSesion(POR_HORA, 180)).toBe(6000);
    expect(precioSesion(POR_HORA, 90)).toBe(3000);
  });

  it("por bloque: el bloque, y cada hora de más", () => {
    expect(precioSesion(BLOQUE, 120)).toBe(5000);
    expect(precioSesion(BLOQUE, 180)).toBe(6500);
    expect(precioSesion(BLOQUE, 240)).toBe(8000);
    expect(precioSesion(BLOQUE, 150)).toBe(5750);
    // Si el productor la acorta, cuesta el bloque.
    expect(precioSesion(BLOQUE, 60)).toBe(5000);
  });

  it("sin precio, nada", () => {
    expect(precioSesion(SIN_PRECIO, 120)).toBeNull();
    expect(tarifaCorta(SIN_PRECIO)).toBe("");
  });

  it("dura al menos el bloque, o el mínimo del estudio si es mayor", () => {
    expect(minimoDeSesion(BLOQUE, 60)).toBe(120);
    expect(minimoDeSesion(BLOQUE, 180)).toBe(180);
    expect(minimoDeSesion(POR_HORA, 60)).toBe(60);
  });

  it("se resume en una línea", () => {
    expect(tarifaCorta(POR_HORA).replace(/\s/g, " ")).toBe("20 €/h");
    expect(tarifaCorta(BLOQUE).replace(/\s/g, " ")).toBe("2 h por 50 € · +15 €/h");
  });
});

describe("con extras", () => {
  it("la tarifa ya los incluye: en el bloque, sumados; por hora, aparte, porque se pagan una vez", () => {
    expect(tarifaCorta(BLOQUE, [MEZCLA]).replace(/\s/g, " ")).toBe("2 h por 100 € · +15 €/h");
    expect(tarifaCorta(POR_HORA, [MEZCLA]).replace(/\s/g, " ")).toBe("20 €/h + 50 €");
    expect(tarifaCorta(POR_HORA, [{ nombre: "Vídeo", precio: null }]).replace(/\s/g, " ")).toBe("20 €/h");
    expect(tarifaCorta(SIN_PRECIO, [MEZCLA])).toBe("");
  });

  it("se suman los que tienen precio; los de «a consultar», no", () => {
    expect(precioTotal(BLOQUE, 180, [MEZCLA])).toBe(11500);
    expect(precioTotal(BLOQUE, 180, [MEZCLA, { nombre: "Grabar un vídeo", precio: null }])).toBe(11500);
    expect(precioTotal(SIN_PRECIO, 180, [MEZCLA])).toBe(5000);
    expect(precioTotal(SIN_PRECIO, 180, [{ nombre: "Vídeo", precio: null }])).toBeNull();
  });

  it("una reserva usa los precios que guardó, también las antiguas, que eran por hora", () => {
    const desde = new Date("2027-01-21T15:00:00Z");
    const hasta = new Date("2027-01-21T18:00:00Z");
    expect(precioReserva({ ...BLOQUE, inicio: desde, fin: hasta, extras: [MEZCLA] })).toBe(11500);
    expect(precioReserva({ ...POR_HORA, inicio: desde, fin: hasta, extras: [] })).toBe(6000);
  });

  it("dentro de una frase, solo baja la mayúscula del principio si es la única", () => {
    expect(["Mezcla y máster", "Mix&Master", "DJ set", "vídeo"].map(enFrase)).toEqual(["mezcla y máster", "Mix&Master", "DJ set", "vídeo"]);
  });

  it("el nombre de la sesión dice lo que lleva", () => {
    expect(sesionConExtras("Grabación", [])).toBe("Grabación");
    expect(sesionConExtras("Grabación", [MEZCLA])).toBe("Grabación + Mezcla y máster");
    expect(sesionConExtras("Grabación", [MEZCLA, { nombre: "DJ set", precio: null }, { nombre: "Vídeo", precio: 1 }])).toBe(
      "Grabación + Mezcla y máster + DJ set + Vídeo",
    );
  });
});
