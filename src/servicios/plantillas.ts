import type { Aviso } from "@/dominio/transiciones";

export type Plantilla =
  | Aviso
  | "solicitud_cliente"
  | "solicitud_productor"
  | "calendario_caido_productor";

export interface Texto {
  asunto: string;
  cuerpo: string;
}

interface Definicion extends Texto {
  para: "cliente" | "productor";
}

/** Textos de la sección 7 de docs/definicion-producto.md. Iguales para todos: el productor solo añade una nota a la confirmación. */
export const PLANTILLAS: Record<Plantilla, Definicion> = {
  solicitud_cliente: {
    para: "cliente",
    asunto: "Solicitud enviada, pendiente de confirmar",
    cuerpo:
      "Hola, {nombre}. {productor} ha recibido tu solicitud para el {fecha}, de {inicio} a {fin}.\n\nTodavía no está confirmada. Tendrás respuesta antes del {limite}.",
  },
  confirmada_cliente: {
    para: "cliente",
    asunto: "Sesión confirmada el {fecha}",
    cuerpo:
      "Hola, {nombre}. Nos vemos el {fecha}, de {inicio} a {fin}, en {direccion}.\n\n{nota}\n\nSi no puedes venir, avisa cuanto antes desde el enlace de tu reserva.",
  },
  senal_cliente: {
    para: "cliente",
    asunto: "Falta la señal para confirmar tu sesión",
    cuerpo:
      "Hola, {nombre}. {productor} puede el {fecha}, de {inicio} a {fin}. Para confirmar la sesión, envía una señal de {importe} antes del {limite}.\n\n{instrucciones}\n\n{devolucion}",
  },
  pago_no_llegado_cliente: {
    para: "cliente",
    asunto: "La señal todavía no ha llegado",
    cuerpo:
      "Hola, {nombre}. {productor} no ve tu señal de {importe} para la sesión del {fecha}. Revisa el envío o escríbele por Instagram. Te guardamos el hueco hasta el {limite}.\n\n{instrucciones}",
  },
  propuesta_cliente: {
    para: "cliente",
    asunto: "{productor} te propone otra hora",
    cuerpo:
      "Hola, {nombre}. Ese hueco no le va bien, pero puede el {fecha}, de {inicio} a {fin}. Responde antes del {limite}.\n\n{senal_propuesta}",
  },
  recordatorio_cliente: {
    para: "cliente",
    asunto: "¿Sigue en pie la sesión del {dia}?",
    cuerpo:
      "Hola, {nombre}. Tienes sesión el {fecha}, de {inicio} a {fin}. Confirma que vienes para que el estudio esté preparado.\n\n{devolucion}",
  },
  aviso_simple_cliente: {
    para: "cliente",
    asunto: "Tu sesión es el {fecha} a las {inicio}",
    cuerpo: "Hola, {nombre}. Te esperamos el {fecha}, de {inicio} a {fin}, en {direccion}.",
  },
  rechazada_cliente: {
    para: "cliente",
    asunto: "No ha podido ser esta vez",
    cuerpo: "Hola, {nombre}. {productor} no puede atender tu solicitud del {fecha}.\n\n{motivo}",
  },
  caducada_cliente: {
    para: "cliente",
    asunto: "Tu solicitud del {fecha} ha caducado",
    cuerpo:
      "Hola, {nombre}. {causa}\n\nEl hueco ha quedado libre. Puedes pedir otro o escribir a {productor} por Instagram.",
  },
  cancelada_cliente: {
    para: "cliente",
    asunto: "Cancelada la sesión del {fecha}",
    cuerpo: "Hola, {nombre}. {quien} la sesión del {fecha}, de {inicio} a {fin}.\n\n{motivo}\n\n{senal}",
  },
  solicitud_productor: {
    para: "productor",
    asunto: "{nombre} pide sesión el {fecha}, {inicio}-{fin}",
    cuerpo:
      "{tipo}, @{instagram}\n\n«{descripcion}»\n\nResponde antes del {limite} o el hueco se liberará.",
  },
  propuesta_rechazada_productor: {
    para: "productor",
    asunto: "{nombre} no puede a la hora que propusiste",
    cuerpo: "La solicitud queda cancelada y el hueco del {fecha}, de {inicio} a {fin}, vuelve a estar libre.",
  },
  pago_declarado_productor: {
    para: "productor",
    asunto: "{nombre} dice que ha pagado la señal",
    cuerpo:
      "Son {importe} por la sesión del {fecha}. Comprueba el cobro en tu cuenta y márcalo para confirmar. Si no lo haces antes del {limite}, el hueco se liberará.",
  },
  cancelada_productor: {
    para: "productor",
    asunto: "Cancelada la sesión de {nombre} del {fecha}",
    cuerpo: "{quien} la sesión del {fecha}, de {inicio} a {fin}. El hueco ha quedado libre.\n\n{senal}",
  },
  calendario_caido_productor: {
    para: "productor",
    asunto: "Tu calendario no está conectado",
    cuerpo:
      "No podemos leer tu calendario, así que hemos dejado de aceptar solicitudes para no duplicar reservas. Si en un rato no se ha recuperado, entra en Ajustes y conéctalo de nuevo.",
  },
};

export const CAMPOS = [
  "nombre", "productor", "estudio", "instagram", "tipo", "descripcion", "fecha", "dia", "inicio", "fin",
  "limite", "direccion", "importe", "instrucciones", "devolucion", "motivo", "causa", "quien", "senal",
  "senal_propuesta", "nota",
] as const;
export type Campo = (typeof CAMPOS)[number];

/** Una sola pasada: lo que escriba un cliente entre llaves no se vuelve a interpretar. */
export function rellenar(texto: string, campos: Partial<Record<Campo, string>>): string {
  return texto
    .replace(/\{([a-z_]+)\}/g, (_, c: Campo) => campos[c] ?? "")
    .replace(/«»/g, "") // El cliente no dejó mensaje.
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
