import { DateTime } from "luxon";
import { franjaDelDia, ocupadosDelDia, type Intervalo } from "./disponibilidad";
import type { DiaCal } from "./semana";
import type { Reglas } from "./tipos";

export interface Colocada<T> {
  cosa: T;
  fecha: string;
  /** Minutos del reloj del estudio, recortados a lo que se ve. */
  desde: number;
  hasta: number;
  /** Si pisa algo ocupado u otra sesión, se dibuja más estrecha para que no lo tape. */
  nivel: number;
}

const DIA = 1440;
const minutoDe = (d: DateTime) => d.hour * 60 + d.minute;

/**
 * Reparte las sesiones por días, en minutos del reloj, con una escala común. De lo demás que tenga el productor
 * solo queda qué horas están ocupadas, dentro del horario del estudio.
 */
export function prepararAgenda<T extends Intervalo>(
  fechas: string[],
  reglas: Reglas,
  cosas: T[],
  ocupados: Intervalo[],
  ahora: Date,
): { dias: DiaCal[]; escala: { desde: number; hasta: number }; colocadas: Colocada<T>[] } {
  const z = reglas.zona;
  const porDia = fechas.map((fecha) => {
    const inicio = DateTime.fromISO(fecha, { zone: z }).startOf("day");
    const fin = inicio.plus({ days: 1 });
    const enMinutos = (x: Intervalo) => ({
      desde: x.inicio <= inicio.toJSDate() ? 0 : minutoDe(DateTime.fromJSDate(x.inicio, { zone: z })),
      hasta: x.fin >= fin.toJSDate() ? DIA : minutoDe(DateTime.fromJSDate(x.fin, { zone: z })),
    });
    const abierto = franjaDelDia(fecha, reglas)?.franja;
    const aMinutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
    return {
      fecha,
      hoy: ahora >= inicio.toJSDate() && ahora < fin.toJSDate(),
      franja: abierto ? { abre: aMinutos(abierto.desde), cierra: aMinutos(abierto.hasta) } : null,
      cosas: cosas.filter((x) => x.inicio < fin.toJSDate() && x.fin > inicio.toJSDate()).map((cosa) => ({ cosa, ...enMinutos(cosa) })),
      ocupados: ocupadosDelDia(fecha, reglas, ocupados).map((o): [number, number] => {
        const { desde, hasta } = enMinutos(o);
        return [desde, hasta];
      }),
    };
  });
  // Un día cerrado solo aparece si hay una sesión. Siempre queda alguno: sin días no hay calendario.
  const visibles = porDia.filter((d) => d.franja || d.cosas.length > 0);
  const dias = visibles.length > 0 ? visibles : porDia.slice(0, 7);
  const limites = dias.flatMap((d) => [
    ...(d.franja ? [[d.franja.abre, d.franja.cierra]] : []),
    ...d.cosas.map((c) => [c.desde, c.hasta]),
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
    dias: dias.map(({ fecha, franja, hoy, ocupados }) => {
      const { abre, cierra } = franja ?? { abre: escala.hasta, cierra: escala.hasta };
      const ya = hoy ? minutoDe(DateTime.fromJSDate(ahora, { zone: z })) : 0;
      return { fecha, abre, cierra, pronto: Math.min(Math.max(ya, abre), cierra), inicios: [], ocupados };
    }),
    colocadas: dias.flatMap(({ fecha, cosas: delDia, ocupados }) => {
      const orden = [...delDia].sort((a, b) => a.desde - b.desde);
      return orden.map((c, i) => {
        const pisa = ([desde, hasta]: [number, number]) => desde < c.hasta && c.desde < hasta;
        const debajo = Number(ocupados.some(pisa)) + orden.slice(0, i).filter((o) => pisa([o.desde, o.hasta])).length;
        return { ...c, fecha, nivel: Math.min(debajo, 2) };
      });
    }),
  };
}
