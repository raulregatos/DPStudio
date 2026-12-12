export { REGLAS_INICIALES } from "./tipos";

/** {horas} se sustituye por el plazo de cancelación vigente. */
export const CONDICIONES_INICIALES =
  "Tu solicitud no es firme hasta que el estudio la confirme. Si se te pide una señal, se descuenta del " +
  "precio final. Puedes cancelar hasta {horas} horas antes y se te devolverá. Si cancelas más tarde o no te " +
  "presentas, el estudio puede quedársela. Si cancela el estudio, se te devolverá siempre.";
