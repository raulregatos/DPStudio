import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { diasAbiertos, huecoValido, iniciosLibres } from "@/dominio/disponibilidad";
import { problemasDeReglas, REGLAS_INICIALES as R } from "@/dominio/tipos";

const m = (iso: string) => DateTime.fromISO(iso, { zone: R.zona }).toJSDate();
const horas = (ds: Date[]) => ds.map((d) => DateTime.fromJSDate(d, { zone: R.zona }).toFormat("HH:mm"));
const ahora = m("2027-01-11T10:00"); // lunes

describe("huecos libres", () => {
  it("respeta el horario de apertura y la duración", () => {
    const h = horas(iniciosLibres("2027-01-14", 120, R, [], ahora));
    expect(h[0]).toBe("11:00");
    expect(h.at(-1)).toBe("19:00");
  });

  it("cierra los domingos", () => {
    expect(iniciosLibres("2027-01-17", 120, R, [], ahora)).toEqual([]);
  });

  it("deja el margen antes y después de lo ocupado", () => {
    const ocupado = [{ inicio: m("2027-01-14T15:00"), fin: m("2027-01-14T17:00") }];
    const h = horas(iniciosLibres("2027-01-14", 120, R, ocupado, ahora));
    expect(h).toContain("12:30"); // termina 14:30, justo 30 min antes
    expect(h).not.toContain("13:00");
    expect(h).not.toContain("17:00");
    expect(h).toContain("17:30");
  });

  it("aplica la antelación mínima y la máxima", () => {
    expect(horas(iniciosLibres("2027-01-12", 120, R, [], m("2027-01-11T15:10")))[0]).toBe("15:30");
    expect(iniciosLibres("2027-03-20", 120, R, [], ahora)).toEqual([]);
    expect(diasAbiertos(R, ahora)).toHaveLength(61);
  });

  it("rechaza huecos con duración o inicio que no se ofrecen", () => {
    const inicio = m("2027-01-14T11:00");
    expect(huecoValido({ inicio, fin: m("2027-01-14T13:00") }, R, [], ahora)).toBe(true);
    expect(huecoValido({ inicio, fin: m("2027-01-14T12:00") }, R, [], ahora)).toBe(false);
    expect(huecoValido({ inicio, fin: m("2027-01-14T20:00") }, R, [], ahora)).toBe(false);
    expect(
      huecoValido({ inicio: m("2027-01-14T11:10"), fin: m("2027-01-14T13:10") }, R, [], ahora),
    ).toBe(false);
  });

  it("mantiene la hora local en los cambios de hora de marzo y octubre", () => {
    // 2027: cambio a verano el 28 de marzo y a invierno el 31 de octubre (domingos).
    const reglas = { ...R, horario: { ...R.horario, 7: { desde: "11:00", hasta: "21:00" } } };
    const marzo = iniciosLibres("2027-03-28", 120, reglas, [], m("2027-03-20T10:00"));
    const octubre = iniciosLibres("2027-10-31", 120, reglas, [], m("2027-10-20T10:00"));
    expect(horas(marzo)[0]).toBe("11:00");
    expect(marzo[0].toISOString()).toBe("2027-03-28T09:00:00.000Z");
    expect(horas(octubre)[0]).toBe("11:00");
    expect(octubre[0].toISOString()).toBe("2027-10-31T10:00:00.000Z");
  });

  it("no repite ni pierde huecos si la jornada cruza el cambio de hora", () => {
    const reglas = { ...R, horario: { ...R.horario, 7: { desde: "00:00", hasta: "24:00" } } };
    const n = (f: string, a: string) => iniciosLibres(f, 120, reglas, [], m(a)).length;
    expect(n("2027-03-28", "2027-03-20T10:00")).toBe((23 - 2) * 2 + 1);
    expect(n("2027-10-31", "2027-10-20T10:00")).toBe((25 - 2) * 2 + 1);
  });
});

describe("reglas incoherentes", () => {
  it("acepta las iniciales y detecta plazos imposibles", () => {
    expect(problemasDeReglas(R)).toEqual([]);
    expect(problemasDeReglas({ ...R, recordatorioH: 48 })).toHaveLength(1);
    expect(problemasDeReglas({ ...R, antelacionMinH: 10 })).toHaveLength(1);
    expect(problemasDeReglas({ ...R, limiteSenalH: 2 })).toHaveLength(1);
  });
});
