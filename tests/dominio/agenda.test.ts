import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { prepararAgenda } from "@/dominio/agenda";
import { REGLAS_INICIALES } from "@/dominio/tipos";

const t = (s: string) => DateTime.fromISO(s, { zone: "Europe/Madrid" }).toJSDate();
const tramo = (inicio: string, fin: string) => ({ inicio: t(inicio), fin: t(fin) });
type Tramo = ReturnType<typeof tramo>;
// 2026-12-18 es viernes; el domingo 20 está cerrado.
const FECHAS = ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"];
const preparar = (sesiones: Tramo[] = [], ocupados: Tramo[] = []) => prepararAgenda(FECHAS, REGLAS_INICIALES, sesiones, ocupados, t("2026-12-18T09:00"));

describe("calendario del productor", () => {
  it("enseña los días abiertos con el horario del estudio", () => {
    const a = preparar();
    expect(a.dias.map((d) => d.fecha)).toEqual(["2026-12-18", "2026-12-19", "2026-12-21"]);
    expect(a.escala).toEqual({ desde: 11 * 60, hasta: 21 * 60 });
  });

  it("una sesión fuera de horario o en día cerrado se ve; un evento suyo no cambia nada", () => {
    const a = preparar([tramo("2026-12-20T09:30", "2026-12-20T11:30")], [tramo("2026-12-18T07:00", "2026-12-18T08:00")]);
    expect(a.dias.map((d) => d.fecha)).toContain("2026-12-20");
    expect(a.escala.desde).toBe(9 * 60);
    expect(a.colocadas).toMatchObject([{ fecha: "2026-12-20", desde: 570, hasta: 690 }]);
  });

  it("un evento de varios días llena cada uno", () => {
    const a = preparar([], [tramo("2026-12-18T00:00", "2026-12-20T00:00")]);
    expect(a.dias.map((d) => d.ocupados)).toEqual([[[660, 1260]], [[660, 1260]], []]);
  });

  it("si una sesión coincide con un evento, no lo tapa", () => {
    const a = preparar([tramo("2026-12-18T16:00", "2026-12-18T18:00"), tramo("2026-12-19T16:00", "2026-12-19T18:00")], [tramo("2026-12-18T17:00", "2026-12-18T19:00")]);
    expect(a.colocadas.map((c) => c.nivel)).toEqual([1, 0]);
  });

  it("una sesión que acaba a medianoche llega al final del día", () => {
    const a = preparar([tramo("2026-12-18T22:00", "2026-12-19T00:00")]);
    expect(a.colocadas).toMatchObject([{ fecha: "2026-12-18", desde: 1320, hasta: 1440 }]);
  });

  it("de hoy, lo que ya ha pasado sale apagado", () => {
    const a = prepararAgenda(FECHAS, REGLAS_INICIALES, [], [], t("2026-12-18T15:30"));
    expect(a.dias[0].pronto).toBe(15 * 60 + 30);
    expect(a.dias[1].pronto).toBe(11 * 60);
  });
});
