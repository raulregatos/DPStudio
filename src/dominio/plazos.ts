import type { Reglas } from "./tipos";

export const HORA = 3_600_000;
export const MINUTO = 60_000;

export const sumarHoras = (d: Date, h: number) => new Date(d.getTime() + h * HORA);
export const enHoras = (n: number) => (n === 1 ? "1 hora" : `${n} horas`);

/** Cuánto antes de la sesión vence cada plazo, si hay tiempo de sobra. */
const LIMITE_RESPUESTA = 12;
const LIMITE_SENAL = 6;
const LIMITE_RECLAMACION = 2;

/**
 * Vence a las `duracion` horas o, si la sesión está cerca, un poco antes de ella. Si queda muy poco, a mitad de camino:
 * así siempre hay algo de tiempo para responder y algo para organizarse, aunque pidan hora para dentro de una hora.
 */
function plazo(ahora: Date, inicio: Date, duracion: number, limite: number): Date {
  const quedan = (inicio.getTime() - ahora.getTime()) / HORA;
  return sumarHoras(ahora, Math.min(duracion, quedan - Math.min(limite, quedan / 2)));
}

export const plazoRespuesta = (ahora: Date, inicio: Date, r: Reglas) => plazo(ahora, inicio, r.plazoRespuestaH, LIMITE_RESPUESTA);
export const plazoSenal = (ahora: Date, inicio: Date, r: Reglas) => plazo(ahora, inicio, r.plazoSenalH, LIMITE_SENAL);
/** Si el cliente dice que ha pagado, la hora se le guarda casi hasta la sesión. */
export const plazoReclamacion = (ahora: Date, inicio: Date) => plazo(ahora, inicio, Infinity, LIMITE_RECLAMACION);
