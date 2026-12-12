import { HORAS_LIMITE_RECLAMACION, type Reglas } from "./tipos";

export const HORA = 3_600_000;
export const MINUTO = 60_000;

export const sumarHoras = (d: Date, h: number) => new Date(d.getTime() + h * HORA);

const antes = (a: Date, b: Date) => (a < b ? a : b);

/** Plazo de respuesta, acortado para que nunca venza demasiado cerca de la sesión. */
export function plazoRespuesta(ahora: Date, inicio: Date, r: Reglas): Date {
  return antes(sumarHoras(ahora, r.plazoRespuestaH), sumarHoras(inicio, -r.limiteRespuestaH));
}

export function plazoSenal(ahora: Date, inicio: Date, r: Reglas): Date {
  return antes(sumarHoras(ahora, r.plazoSenalH), sumarHoras(inicio, -r.limiteSenalH));
}

export function plazoReclamacion(inicio: Date): Date {
  return sumarHoras(inicio, -HORAS_LIMITE_RECLAMACION);
}

/** El pago no ha llegado: vuelve a contar el plazo, o lo que quede si la sesión está muy cerca. */
export function plazoSenalReabierto(ahora: Date, inicio: Date, r: Reglas): Date {
  const normal = plazoSenal(ahora, inicio, r);
  return normal > ahora ? normal : plazoReclamacion(inicio);
}

export function mitadDelPlazo(desde: Date, hasta: Date): Date {
  return new Date((desde.getTime() + hasta.getTime()) / 2);
}
