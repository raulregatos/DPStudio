export { REGLAS_INICIALES } from "./tipos";

/** Para quien no pide señales. */
export const CONDICIONES_SIN_SENAL =
  "Tu solicitud no es firme hasta que el estudio la confirme. Puedes cancelar hasta {horas} horas antes de la sesión. " +
  "Después ya no se puede desde la web: si te surge algo, escribe al estudio por Instagram.";

/** {horas} se sustituye por el plazo de cancelación vigente. */
export const CONDICIONES_INICIALES =
  "Tu solicitud no es firme hasta que el estudio la confirme. Si se te pide una señal, se descuenta del " +
  "precio final. Puedes cancelar hasta {horas} horas antes y se te devolverá. Después ya no se puede desde la web, y " +
  "si no vienes el estudio puede quedársela. Si cancela el estudio, se te devolverá siempre.";

/** Las que se guardaban tal cual en los ajustes del primer estudio. Quien las tenga, usa las automáticas. */
export const CONDICIONES_ANTERIORES =
  "Tu solicitud no es firme hasta que el estudio la confirme. Si se te pide una señal, se descuenta del " +
  "precio final. Puedes cancelar hasta {horas} horas antes y se te devolverá. Si cancelas más tarde o no te " +
  "presentas, el estudio puede quedársela. Si cancela el estudio, se te devolverá siempre.";
