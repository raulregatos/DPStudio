import { hora } from "./formato";
import type { Horario } from "./tipos";

/** Un día tal como llega del servidor. Todo en ISO. */
export interface Dia {
  fecha: string;
  /** Horas de inicio en las que cabe la sesión. */
  inicios: string[];
  ocupados: [string, string][];
  /** Antes de este momento ya no se puede pedir. */
  desde: string;
}

export interface Inicio {
  min: number;
  iso: string;
}
/** El mismo día en minutos del reloj del estudio, para dibujarlo. Así un cambio de hora no descoloca nada. */
export interface DiaCal {
  fecha: string;
  abre: number;
  cierra: number;
  /** Hasta aquí es demasiado pronto para pedir. Igual que `abre` si no afecta a este día. */
  pronto: number;
  inicios: Inicio[];
  ocupados: [number, number][];
}

/** Cuánto se puede fallar al pulsar cerca de una hora válida. */
const TOLERANCIA = 60;

const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const minutoLocal = (iso: string, zona: string) => minutos(hora(new Date(iso), zona));
const entre = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 60_000;

export const reloj = (min: number) => `${Math.floor(min / 60) % 24}:${String(min % 60).padStart(2, "0")}`;

const franja = (fecha: string, horario: Horario) =>
  horario[String(new Date(`${fecha}T12:00:00Z`).getUTCDay() || 7) as keyof Horario];

/** Días que abre el estudio, desde el primero con hueco. */
export function prepararDias(dias: Dia[], horario: Horario, zona: string): DiaCal[] {
  const abiertos = dias.flatMap((d): DiaCal[] => {
    const f = franja(d.fecha, horario);
    if (!f) return [];
    const [abre, cierra] = [minutos(f.desde), minutos(f.hasta)];
    // «desde» puede caer antes, durante o después de este día: se compara la fecha en la zona del estudio.
    const fechaDesde = new Intl.DateTimeFormat("sv-SE", { timeZone: zona }).format(new Date(d.desde));
    const pronto = fechaDesde > d.fecha ? cierra : fechaDesde < d.fecha ? abre : minutoLocal(d.desde, zona);
    return [
      {
        fecha: d.fecha,
        abre,
        cierra,
        pronto: Math.min(Math.max(pronto, abre), cierra),
        inicios: d.inicios.map((iso) => ({ iso, min: minutoLocal(iso, zona) })),
        ocupados: d.ocupados.map(([a, b]) => [minutoLocal(a, zona), minutoLocal(a, zona) + entre(a, b)]),
      },
    ];
  });
  const primero = abiertos.findIndex((d) => d.inicios.length > 0);
  return primero < 0 ? [] : abiertos.slice(primero);
}

/** De la apertura más temprana al cierre más tardío, en horas enteras: todos los días comparten escala. */
export function escalaComun(dias: DiaCal[]): { desde: number; hasta: number } {
  return {
    desde: Math.floor(Math.min(...dias.map((d) => d.abre)) / 60) * 60,
    hasta: Math.ceil(Math.max(...dias.map((d) => d.cierra)) / 60) * 60,
  };
}

export type Zona = "libre" | "ocupado" | "pronto" | "cerrado";

export function zonaEn(d: DiaCal, min: number): Zona {
  if (min < d.abre || min >= d.cierra) return "cerrado";
  if (d.ocupados.some(([a, b]) => min >= a && min < b)) return "ocupado";
  return min < d.pronto ? "pronto" : "libre";
}

const cercano = (inicios: Inicio[], min: number): Inicio | null =>
  inicios.reduce<Inicio | null>((m, i) => (m && Math.abs(m.min - min) <= Math.abs(i.min - min) ? m : i), null);

/** Al soltar: la hora válida más próxima de ese día. */
export const masCercano = (d: DiaCal, min: number) => cercano(d.inicios, min);

/** Al pulsar: la hora válida cuya sesión cubre ese punto o queda justo al lado, sin saltar por encima de algo ocupado. */
export function inicioEn(d: DiaCal, min: number, duracion: number): Inicio | null {
  if (zonaEn(d, min) !== "libre") return null;
  return cercano(
    d.inicios.filter(
      ({ min: i }) =>
        min >= i - TOLERANCIA &&
        min < i + duracion + TOLERANCIA &&
        !d.ocupados.some(([a, b]) => a < Math.max(min, i) && b > Math.min(min, i)),
    ),
    Math.floor(min / 30) * 30,
  );
}
