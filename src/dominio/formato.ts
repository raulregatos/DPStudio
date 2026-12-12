import { DateTime } from "luxon";

const local = (d: Date, zona: string) => DateTime.fromJSDate(d, { zone: zona }).setLocale("es");

export const fechaLarga = (d: Date, zona: string) => local(d, zona).toFormat("cccc d 'de' LLLL");
export const fechaCorta = (d: Date, zona: string) => local(d, zona).toFormat("ccc d LLL");
export const diaSemana = (d: Date, zona: string) => local(d, zona).toFormat("cccc");
export const hora = (d: Date, zona: string) => local(d, zona).toFormat("H:mm");
export const fechaHora = (d: Date, zona: string) => `${fechaLarga(d, zona)} a las ${hora(d, zona)}`;

export function dinero(centimos: number): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: centimos % 100 === 0 ? 0 : 2,
  }).format(centimos / 100);
}

export function duracion(inicio: Date, fin: Date): string {
  return duracionMin((fin.getTime() - inicio.getTime()) / 60_000);
}

export function duracionMin(min: number): string {
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

/** Precio de la sesión en céntimos. */
export function precioSesion(precioHora: number, inicio: Date, fin: Date): number {
  return Math.round((precioHora * (fin.getTime() - inicio.getTime())) / 3_600_000);
}
