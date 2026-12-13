import { describe, expect, it } from "vitest";
import { ocupadosDelDia } from "@/dominio/disponibilidad";
import { escalaComun, inicioEn, masCercano, prepararDias, reloj, zonaEn, type Dia, type DiaCal } from "@/dominio/semana";
import { REGLAS_INICIALES, type Horario } from "@/dominio/tipos";

const Z = "Europe/Madrid";
const manana = { desde: "09:30", hasta: "14:00" };
const tarde = { desde: "16:30", hasta: "24:00" };
const horario: Horario = { 1: manana, 2: tarde, 3: manana, 4: manana, 5: manana, 6: null, 7: null };
const PASADO = "2026-01-01T00:00:00Z";
const dia = (fecha: string, inicios: string[] = [], mas: Partial<Dia> = {}): Dia => ({ fecha, inicios, ocupados: [], desde: PASADO, ...mas });

describe("ocupadosDelDia", () => {
  const o = (a: string, b: string) => ({ inicio: new Date(a), fin: new Date(b) });
  it("recorta al horario, une lo que se toca y deja fuera lo de otros días", () => {
    // Abre de 11 a 21, hora de Madrid (UTC+1 en enero).
    const r = ocupadosDelDia("2027-01-21", REGLAS_INICIALES, [
      o("2027-01-21T14:00:00Z", "2027-01-21T15:00:00Z"),
      o("2027-01-21T07:00:00Z", "2027-01-21T11:00:00Z"),
      o("2027-01-21T15:00:00Z", "2027-01-21T16:00:00Z"),
      o("2027-01-22T10:00:00Z", "2027-01-22T12:00:00Z"),
    ]);
    expect(r).toEqual([o("2027-01-21T10:00:00Z", "2027-01-21T11:00:00Z"), o("2027-01-21T14:00:00Z", "2027-01-21T16:00:00Z")]);
  });
  it("un día cerrado no tiene nada ocupado", () => {
    expect(ocupadosDelDia("2027-01-24", REGLAS_INICIALES, [o("2027-01-24T10:00:00Z", "2027-01-24T12:00:00Z")])).toEqual([]);
  });
});

describe("prepararDias", () => {
  it("quita los días cerrados y los primeros sin hueco, pero enseña los completos", () => {
    // Del viernes 18 al miércoles 23: sábado y domingo cierra.
    const dias = [
      dia("2026-12-18"), dia("2026-12-19"), dia("2026-12-20"),
      dia("2026-12-21", ["2026-12-21T09:00:00Z"]), dia("2026-12-22"), dia("2026-12-23", ["2026-12-23T09:00:00Z"]),
    ];
    expect(prepararDias(dias, horario, Z).map((d) => d.fecha)).toEqual(["2026-12-21", "2026-12-22", "2026-12-23"]);
    expect(prepararDias([dia("2026-12-21")], horario, Z)).toEqual([]);
  });

  it("mide en el reloj del estudio a los dos lados del cambio de hora y hasta medianoche", () => {
    const abierto: Horario = { ...horario, 5: tarde, 1: tarde };
    const [antes, despues] = prepararDias(
      [
        dia("2027-03-26", ["2027-03-26T16:00:00Z"], { ocupados: [["2027-03-26T21:00:00Z", "2027-03-26T23:00:00Z"]] }),
        dia("2027-03-29", ["2027-03-29T15:00:00Z"]),
      ],
      abierto,
      Z,
    );
    expect(antes.inicios[0].min).toBe(1020);
    expect(despues.inicios[0].min).toBe(1020);
    expect(antes.ocupados).toEqual([[1320, 1440]]);
  });

  it("marca lo que es demasiado pronto, antes, durante y después del límite", () => {
    const desde = "2026-12-22T17:00:00Z"; // Martes 22 a las 18:00.
    const dias = ["2026-12-21", "2026-12-22", "2026-12-23"].map((f) => dia(f, ["2026-12-22T17:00:00Z"], { desde }));
    expect(prepararDias(dias, horario, Z).map((d) => d.pronto)).toEqual([840, 1080, 570]);
  });

  it("usa la misma escala, en horas enteras, con horarios distintos", () => {
    const dias = prepararDias([dia("2026-12-21", ["2026-12-21T09:00:00Z"]), dia("2026-12-22")], horario, Z);
    expect(escalaComun(dias)).toEqual({ desde: 540, hasta: 1440 });
  });
});

describe("elegir en el calendario", () => {
  const i = (min: number) => ({ min, iso: String(min) });
  // Abre de 11 a 21. Ocupado de 14 a 16, con media hora de margen a cada lado.
  const d: DiaCal = {
    fecha: "x", abre: 660, cierra: 1260, pronto: 660,
    inicios: [660, 690, 990, 1020, 1050, 1080, 1110, 1140].map(i),
    ocupados: [[840, 960]],
  };

  it("distingue lo ocupado de lo cerrado, lo libre y lo que es demasiado pronto", () => {
    expect([600, 700, 840, 959, 960, 1260].map((m) => zonaEn(d, m))).toEqual(["cerrado", "libre", "ocupado", "ocupado", "libre", "cerrado"]);
    expect(zonaEn({ ...d, pronto: 720 }, 700)).toBe("pronto");
  });

  it("empieza donde se pulsa, o en la hora válida de al lado", () => {
    expect(inicioEn(d, 1045, 120)?.min).toBe(1020);
    expect(inicioEn(d, 965, 120)?.min).toBe(990); // Margen tras lo ocupado.
    expect(inicioEn(d, 1250, 120)?.min).toBe(1140); // Cerca del cierre.
    expect(inicioEn(d, 800, 120)?.min).toBe(690);
  });

  it("no salta por encima de lo ocupado ni elige donde no cabe", () => {
    expect(inicioEn(d, 900, 120)).toBeNull();
    const estrecho = { ...d, inicios: [1140].map(i), ocupados: [[840, 960], [1020, 1080]] as [number, number][] };
    expect(inicioEn(estrecho, 990, 120)).toBeNull();
  });

  it("al soltar va a la hora válida más próxima del día", () => {
    expect(masCercano(d, 850)?.min).toBe(990);
    expect(masCercano(d, 0)?.min).toBe(660);
    expect(masCercano({ ...d, inicios: [] }, 700)).toBeNull();
  });

  it("escribe la hora, también a medianoche", () => {
    expect([reloj(660), reloj(1410), reloj(1440)]).toEqual(["11:00", "23:30", "0:00"]);
  });
});
