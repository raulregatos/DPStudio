import { DateTime } from "luxon";
import { MINUTO, sumarHoras } from "./plazos";
import type { Franja, Horario, Reglas } from "./tipos";

export interface Intervalo {
  inicio: Date;
  fin: Date;
}

export const PASO_MIN = 30;

/** Solapan o dejan menos hueco entre medias que el margen exigido. */
export function chocan(a: Intervalo, b: Intervalo, margenMin: number): boolean {
  const m = margenMin * MINUTO;
  return a.inicio.getTime() < b.fin.getTime() + m && b.inicio.getTime() < a.fin.getTime() + m;
}

function horaLocal(dia: DateTime, hora: string): DateTime {
  if (hora === "24:00") return dia.startOf("day").plus({ days: 1 });
  const [h, m] = hora.split(":").map(Number);
  return dia.set({ hour: h, minute: m, second: 0, millisecond: 0 });
}

export function franjaDelDia(fecha: string, reglas: Reglas): (Intervalo & { franja: Franja }) | null {
  const dia = DateTime.fromISO(fecha, { zone: reglas.zona });
  if (!dia.isValid) return null;
  const franja = reglas.horario[String(dia.weekday) as keyof Horario];
  if (!franja) return null;
  return {
    franja,
    inicio: horaLocal(dia, franja.desde).toJSDate(),
    fin: horaLocal(dia, franja.hasta).toJSDate(),
  };
}

/** Horas de inicio libres de un día ("yyyy-MM-dd" en la zona del estudio). */
export function iniciosLibres(
  fecha: string,
  duracionMin: number,
  reglas: Reglas,
  ocupados: Intervalo[],
  ahora: Date,
): Date[] {
  const dia = franjaDelDia(fecha, reglas);
  if (!dia) return [];
  const libres: Date[] = [];
  const primero = sumarHoras(ahora, reglas.antelacionMinH);
  const ultimo = sumarHoras(ahora, reglas.antelacionMaxDias * 24);
  for (let t = dia.inicio.getTime(); t + duracionMin * MINUTO <= dia.fin.getTime(); t += PASO_MIN * MINUTO) {
    const hueco = { inicio: new Date(t), fin: new Date(t + duracionMin * MINUTO) };
    if (hueco.inicio < primero || hueco.inicio > ultimo) continue;
    if (ocupados.some((o) => chocan(hueco, o, reglas.margenMin))) continue;
    libres.push(hueco.inicio);
  }
  return libres;
}

/** Lo ocupado dentro del horario de un día, uniendo lo que se toca: no se distingue un evento de otro. */
export function ocupadosDelDia(fecha: string, reglas: Reglas, ocupados: Intervalo[]): Intervalo[] {
  const dia = franjaDelDia(fecha, reglas);
  if (!dia) return [];
  const tramos: Intervalo[] = [];
  for (const o of [...ocupados].sort((a, b) => a.inicio.getTime() - b.inicio.getTime())) {
    const inicio = o.inicio > dia.inicio ? o.inicio : dia.inicio;
    const fin = o.fin < dia.fin ? o.fin : dia.fin;
    if (inicio >= fin) continue;
    const ultimo = tramos.at(-1);
    if (ultimo && inicio <= ultimo.fin) ultimo.fin = fin > ultimo.fin ? fin : ultimo.fin;
    else tramos.push({ inicio, fin });
  }
  return tramos;
}

/** Fechas locales que entran en la antelación máxima. */
export function diasAbiertos(reglas: Reglas, ahora: Date): string[] {
  const hoy = DateTime.fromJSDate(ahora, { zone: reglas.zona }).startOf("day");
  const dias: string[] = [];
  for (let i = 0; i <= reglas.antelacionMaxDias; i++) dias.push(hoy.plus({ days: i }).toISODate()!);
  return dias;
}

export function huecoValido(
  hueco: Intervalo,
  reglas: Reglas,
  ocupados: Intervalo[],
  ahora: Date,
): boolean {
  const duracion = (hueco.fin.getTime() - hueco.inicio.getTime()) / MINUTO;
  if (!duracionValida(duracion, reglas)) return false;
  const fecha = DateTime.fromJSDate(hueco.inicio, { zone: reglas.zona }).toISODate();
  if (!fecha) return false;
  return iniciosLibres(fecha, duracion, reglas, ocupados, ahora).some(
    (d) => d.getTime() === hueco.inicio.getTime(),
  );
}

export function duracionValida(min: number, r: Reglas): boolean {
  return min >= r.duracionMinH * 60 && min <= r.duracionMaxH * 60 && min % PASO_MIN === 0;
}
