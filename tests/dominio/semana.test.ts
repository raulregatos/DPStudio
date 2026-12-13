import { describe, expect, it } from "vitest";
import { diasVisibles, escalaComun, huecosDelDia, minutoLocal, paginaDe } from "@/dominio/semana";
import type { Horario } from "@/dominio/tipos";

const manana = { desde: "09:00", hasta: "14:00" };
const tarde = { desde: "16:30", hasta: "24:00" };
const horario: Horario = { 1: manana, 2: tarde, 3: manana, 4: manana, 5: manana, 6: null, 7: null };

describe("semana", () => {
  it("une los inicios que se tocan y separa los huecos distintos", () => {
    expect(huecosDelDia([660, 690, 720, 1110, 1140], 120)).toEqual([[660, 840], [1110, 1260]]);
    expect(huecosDelDia([], 120)).toEqual([]);
  });

  it("usa la misma escala con horarios distintos, también hasta medianoche", () => {
    expect(escalaComun(horario)).toEqual({ desde: 540, hasta: 1440 });
  });

  it("quita los días cerrados y los primeros sin hueco, pero enseña los completos", () => {
    const dia = (fecha: string, n = 0) => ({ fecha, inicios: Array<string>(n).fill("x") });
    // Del viernes 18 al miércoles 23: sábado y domingo cierra.
    const dias = [dia("2026-12-18"), dia("2026-12-19"), dia("2026-12-20"), dia("2026-12-21", 2), dia("2026-12-22"), dia("2026-12-23", 1)];
    expect(diasVisibles(dias, horario).map((d) => d.fecha)).toEqual(["2026-12-21", "2026-12-22", "2026-12-23"]);
    expect(diasVisibles([dia("2026-12-21")], horario)).toEqual([]);
  });

  it("mide la hora en el reloj del estudio a los dos lados del cambio de hora", () => {
    expect(minutoLocal("2027-03-27T15:00:00Z", "Europe/Madrid")).toBe(960);
    expect(minutoLocal("2027-03-29T14:00:00Z", "Europe/Madrid")).toBe(960);
  });

  it("encuentra la página del día elegido", () => {
    const dias = Array.from({ length: 13 }, (_, i) => ({ fecha: `d${i}`, inicios: [] }));
    expect([paginaDe(dias, "d5"), paginaDe(dias, "d6"), paginaDe(dias, "d12"), paginaDe(dias, null)]).toEqual([0, 1, 2, 0]);
  });
});
