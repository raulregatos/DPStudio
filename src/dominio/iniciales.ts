export { REGLAS_INICIALES } from "./tipos";

/** Para quien no pide señales. */
export const CONDICIONES_SIN_SENAL =
  "Tu solicitud no es firme hasta que el estudio la confirme. Si no puedes venir, cancela cuanto antes, como tarde " +
  "{horas} horas antes de la sesión.";

/** {horas} se sustituye por el plazo de cancelación vigente. */
export const CONDICIONES_INICIALES =
  "Tu solicitud no es firme hasta que el estudio la confirme. Si se te pide una señal, se descuenta del " +
  "precio final. Puedes cancelar hasta {horas} horas antes y se te devolverá. Si cancelas más tarde o no te " +
  "presentas, el estudio puede quedársela. Si cancela el estudio, se te devolverá siempre.";
