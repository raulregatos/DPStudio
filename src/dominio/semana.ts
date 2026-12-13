import { hora } from "./formato";
import type { Horario } from "./tipos";

/** Cada día llega con las horas de inicio en las que cabe la sesión. */
export interface Dia {
  fecha: string;
  inicios: string[];
}

export const DIAS_POR_PAGINA = 6;

const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
/** Minuto del día en el reloj del estudio. Así un cambio de hora no descoloca los días. */
export const minutoLocal = (iso: string, zona: string) => minutos(hora(new Date(iso), zona));

const franja = (fecha: string, horario: Horario) =>
  horario[String(new Date(`${fecha}T12:00:00Z`).getUTCDay() || 7) as keyof Horario];

/** Días que abre el estudio, desde el primero con hueco. */
export function diasVisibles(dias: Dia[], horario: Horario): Dia[] {
  const abiertos = dias.filter((d) => franja(d.fecha, horario));
  const primero = abiertos.findIndex((d) => d.inicios.length > 0);
  return primero < 0 ? [] : abiertos.slice(primero);
}

/** De la apertura más temprana al cierre más tardío: todos los días comparten escala. */
export function escalaComun(horario: Horario): { desde: number; hasta: number } {
  const franjas = Object.values(horario).filter((f) => f !== null);
  return {
    desde: Math.min(...franjas.map((f) => minutos(f.desde))),
    hasta: Math.max(...franjas.map((f) => minutos(f.hasta))),
  };
}

/** Tramos en los que cabe la sesión, uniendo los que se tocan. */
export function huecosDelDia(inicios: number[], duracion: number): [number, number][] {
  const tramos: [number, number][] = [];
  for (const i of [...inicios].sort((a, b) => a - b)) {
    const ultimo = tramos.at(-1);
    if (ultimo && i <= ultimo[1]) ultimo[1] = Math.max(ultimo[1], i + duracion);
    else tramos.push([i, i + duracion]);
  }
  return tramos;
}

export const paginaDe = (dias: Dia[], fecha: string | null) =>
  Math.max(0, Math.floor(dias.findIndex((d) => d.fecha === fecha) / DIAS_POR_PAGINA));
