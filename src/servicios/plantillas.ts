import type { Aviso } from "@/dominio/transiciones";

export type Plantilla =
  | Aviso
  | "solicitud_cliente"
  | "solicitud_productor"
  | "desajuste_productor"
  | "calendario_caido_productor";

export interface Texto {
  asunto: string;
  cuerpo: string;
}

interface Definicion extends Texto {
  titulo: string;
  para: "cliente" | "productor";
}

/** Textos de la sección 7 de docs/definicion-producto.md. El productor puede cambiarlos en ajustes. */
export const PLANTILLAS: Record<Plantilla, Definicion> = {
  solicitud_cliente: {
    titulo: "Solicitud recibida",
    para: "cliente",
    asunto: "Solicitud enviada, pendiente de confirmar",
    cuerpo:
      "Hola, {nombre}. {productor} ha recibido tu solicitud para el {fecha}, de {inicio} a {fin}.\n\nTodavía no está confirmada. Tendrás respuesta antes del {limite}.",
  },
  confirmada_cliente: {
    titulo: "Sesión confirmada",
    para: "cliente",
    asunto: "Sesión confirmada el {fecha}",
    cuerpo:
      "Hola, {nombre}. Nos vemos el {fecha}, de {inicio} a {fin}, en {direccion}.\n\nSi no puedes venir, avisa cuanto antes desde el enlace de tu reserva.",
  },
  senal_cliente: {
    titulo: "Petición de señal",
    para: "cliente",
    asunto: "Falta la señal para confirmar tu sesión",
    cuerpo:
      "Hola, {nombre}. {productor} puede el {fecha}, de {inicio} a {fin}. Para confirmar la sesión, envía una señal de {importe} antes del {limite}.\n\n{instrucciones}\n\n{devolucion}",
  },
  pago_no_llegado_cliente: {
    titulo: "La señal no ha llegado",
    para: "cliente",
    asunto: "La señal todavía no ha llegado",
    cuerpo:
      "Hola, {nombre}. {productor} no ve tu señal de {importe} para la sesión del {fecha}. Revisa el envío o escríbele por Instagram. Te guardamos el hueco hasta el {limite}.\n\n{instrucciones}",
  },
  propuesta_cliente: {
    titulo: "Otra hora",
    para: "cliente",
    asunto: "{productor} te propone otra hora",
    cuerpo:
      "Hola, {nombre}. Ese hueco no le va bien, pero puede el {fecha}, de {inicio} a {fin}. Responde antes del {limite}.\n\n{senal_propuesta}",
  },
  recordatorio_cliente: {
    titulo: "Recordatorio con respuesta",
    para: "cliente",
    asunto: "¿Sigue en pie la sesión del {dia}?",
    cuerpo:
      "Hola, {nombre}. Tienes sesión el {fecha}, de {inicio} a {fin}. Confirma que vienes para que el estudio esté preparado.\n\n{devolucion}",
  },
  aviso_simple_cliente: {
    titulo: "Aviso del día anterior",
    para: "cliente",
    asunto: "Tu sesión es el {fecha} a las {inicio}",
    cuerpo: "Hola, {nombre}. Te esperamos el {fecha}, de {inicio} a {fin}, en {direccion}.",
  },
  rechazada_cliente: {
    titulo: "Solicitud rechazada",
    para: "cliente",
    asunto: "No ha podido ser esta vez",
    cuerpo: "Hola, {nombre}. {productor} no puede atender tu solicitud del {fecha}.\n\n{motivo}",
  },
  caducada_cliente: {
    titulo: "Solicitud caducada",
    para: "cliente",
    asunto: "Tu solicitud del {fecha} ha caducado",
    cuerpo:
      "Hola, {nombre}. {causa}\n\nEl hueco ha quedado libre. Puedes pedir otro o escribir a {productor} por Instagram.",
  },
  cancelada_cliente: {
    titulo: "Cancelación",
    para: "cliente",
    asunto: "Cancelada la sesión del {fecha}",
    cuerpo: "Hola, {nombre}. {quien} la sesión del {fecha}, de {inicio} a {fin}.\n\n{motivo}\n\n{senal}",
  },
  solicitud_productor: {
    titulo: "Nueva solicitud",
    para: "productor",
    asunto: "{nombre} pide sesión el {fecha}, {inicio}-{fin}",
    cuerpo:
      "{tipo}, @{instagram}\n\n«{descripcion}»\n\nResponde antes del {limite} o el hueco se liberará.",
  },
  mitad_plazo_productor: {
    titulo: "Plazo a punto de vencer",
    para: "productor",
    asunto: "{nombre} sigue esperando tu respuesta",
    cuerpo: "Pidió sesión el {fecha}, de {inicio} a {fin}. El hueco se liberará el {limite}.",
  },
  propuesta_aceptada_productor: {
    titulo: "Otra hora aceptada",
    para: "productor",
    asunto: "{nombre} acepta la hora que propusiste",
    cuerpo: "La sesión queda para el {fecha}, de {inicio} a {fin}.\n\n{senal_pedida}",
  },
  propuesta_rechazada_productor: {
    titulo: "Otra hora rechazada",
    para: "productor",
    asunto: "{nombre} no puede a la hora que propusiste",
    cuerpo: "La solicitud queda cancelada y el hueco del {fecha}, de {inicio} a {fin}, vuelve a estar libre.",
  },
  pago_declarado_productor: {
    titulo: "Pago por comprobar",
    para: "productor",
    asunto: "{nombre} dice que ha pagado la señal",
    cuerpo:
      "Son {importe} por la sesión del {fecha}. Comprueba el cobro en tu cuenta y márcalo para confirmar. Si no lo haces antes del {limite}, el hueco se liberará.",
  },
  sin_respuesta_productor: {
    titulo: "Cliente sin responder",
    para: "productor",
    asunto: "{nombre} no ha contestado al recordatorio",
    cuerpo: "La sesión es el {fecha} a las {inicio}. Sigue confirmada, pero conviene que le escribas.",
  },
  caducada_productor: {
    titulo: "Solicitud caducada",
    para: "productor",
    asunto: "Ha caducado la solicitud de {nombre}",
    cuerpo: "{causa}\n\nEl hueco del {fecha}, de {inicio} a {fin}, vuelve a estar libre.",
  },
  cancelada_productor: {
    titulo: "Cancelación",
    para: "productor",
    asunto: "Cancelada la sesión de {nombre} del {fecha}",
    cuerpo: "{quien} la sesión del {fecha}, de {inicio} a {fin}. El hueco ha quedado libre.\n\n{senal}",
  },
  desajuste_productor: {
    titulo: "Cambio en el calendario",
    para: "productor",
    asunto: "Has cambiado en el calendario la sesión de {nombre}",
    cuerpo:
      "El evento del {fecha}, de {inicio} a {fin}, ya no está como estaba. La reserva no ha cambiado y el cliente no sabe nada. Entra para decidir qué hacer.",
  },
  calendario_caido_productor: {
    titulo: "Calendario sin conexión",
    para: "productor",
    asunto: "Tu calendario no está conectado",
    cuerpo:
      "No podemos leer tu calendario, así que hemos dejado de aceptar solicitudes para no duplicar reservas. Si en un rato no se ha recuperado, entra en Ajustes y conéctalo de nuevo.",
  },
};

export const CAMPOS = [
  "nombre", "productor", "estudio", "instagram", "tipo", "descripcion", "fecha", "dia", "inicio", "fin",
  "limite", "direccion", "importe", "instrucciones", "devolucion", "motivo", "causa", "quien", "senal",
  "senal_propuesta", "senal_pedida",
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

export function camposDesconocidos(texto: string): string[] {
  return [...texto.matchAll(/\{([^{}]*)\}/g)]
    .map((m) => m[1])
    .filter((c) => !(CAMPOS as readonly string[]).includes(c));
}
