import { DateTime } from "luxon";
import { franjaDelDia, type Intervalo } from "./disponibilidad";
import type { DiaCal } from "./semana";
import type { Reglas } from "./tipos";

/** Lo que se dibuja en el calendario del productor. Una reserva siempre se ve; un evento suyo, solo en horario de estudio. */
export interface Cosa extends Intervalo {
  reserva: boolean;
}

export interface Colocada<T> {
  cosa: T;
  fecha: string;
  /** Minutos del reloj del estudio, recortados a lo que se ve. */
  desde: number;
  hasta: number;
  /** Cuántas cosas pisa: se dibuja más estrecha para que no las tape. */
  nivel: number;
}

const DIA = 1440;
const minutoDe = (d: DateTime) => d.hour * 60 + d.minute;

/** Reparte reservas y eventos por días, en minutos del reloj, con una escala común. */
export function prepararAgenda<T extends Cosa>(
  fechas: string[],
  reglas: Reglas,
  cosas: T[],
  ahora: Date,
): { dias: DiaCal[]; escala: { desde: number; hasta: number }; colocadas: Colocada<T>[] } {
  const z = reglas.zona;
  const porDia = fechas.map((fecha) => {
    const inicio = DateTime.fromISO(fecha, { zone: z }).startOf("day");
    const fin = inicio.plus({ days: 1 });
    const abierto = franjaDelDia(fecha, reglas)?.franja;
    const aMinutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
    return {
      fecha,
      hoy: ahora >= inicio.toJSDate() && ahora < fin.toJSDate(),
      franja: abierto ? { abre: aMinutos(abierto.desde), cierra: aMinutos(abierto.hasta) } : null,
      cosas: cosas
        .filter((c) => c.inicio < fin.toJSDate() && c.fin > inicio.toJSDate())
        .map((cosa) => ({
          cosa,
          desde: cosa.inicio <= inicio.toJSDate() ? 0 : minutoDe(DateTime.fromJSDate(cosa.inicio, { zone: z })),
          hasta: cosa.fin >= fin.toJSDate() ? DIA : minutoDe(DateTime.fromJSDate(cosa.fin, { zone: z })),
        })),
    };
  });
  // Un día cerrado solo aparece si hay una sesión. Siempre queda alguno: sin días no hay calendario.
  const visibles = porDia.filter((d) => d.franja || d.cosas.some((c) => c.cosa.reserva));
  const dias = visibles.length > 0 ? visibles : porDia.slice(0, 7);
  const limites = dias.flatMap((d) => [
    ...(d.franja ? [[d.franja.abre, d.franja.cierra]] : []),
    ...d.cosas.filter((c) => c.cosa.reserva).map((c) => [c.desde, c.hasta]),
  ]);
  const escala =
    limites.length > 0
      ? {
          desde: Math.floor(Math.min(...limites.map(([a]) => a)) / 60) * 60,
          hasta: Math.ceil(Math.max(...limites.map(([, b]) => b)) / 60) * 60,
        }
      : { desde: 10 * 60, hasta: 22 * 60 };

  return {
    escala,
    dias: dias.map(({ fecha, franja, hoy }) => {
      const { abre, cierra } = franja ?? { abre: escala.hasta, cierra: escala.hasta };
      const ya = hoy ? minutoDe(DateTime.fromJSDate(ahora, { zone: z })) : 0;
      return { fecha, abre, cierra, pronto: Math.min(Math.max(ya, abre), cierra), inicios: [], ocupados: [] };
    }),
    colocadas: dias.flatMap(({ fecha, cosas: delDia }) => {
      const vistas = delDia
        .map((c) => ({ ...c, desde: Math.max(c.desde, escala.desde), hasta: Math.min(c.hasta, escala.hasta) }))
        .filter((c) => c.desde < c.hasta)
        .sort((a, b) => Number(a.cosa.reserva) - Number(b.cosa.reserva) || a.desde - b.desde);
      return vistas.map((c, i) => ({
        ...c,
        fecha,
        nivel: Math.min(vistas.slice(0, i).filter((o) => o.desde < c.hasta && c.desde < o.hasta).length, 2),
      }));
    }),
  };
}
