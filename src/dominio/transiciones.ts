import {
  HORA,
  mitadDelPlazo,
  plazoReclamacion,
  plazoRespuesta,
  plazoSenal,
  plazoSenalReabierto,
  sumarHoras,
} from "./plazos";
import {
  DIAS_PARA_MARCAR_AUSENCIA,
  ESTADOS_PENDIENTES,
  HORAS_AVISO_SIMPLE,
  HORAS_SIN_RESPUESTA,
  type Estado,
  type Reglas,
} from "./tipos";

export type Causa = "sin_respuesta" | "propuesta_sin_respuesta" | "senal_vencida" | "pago_sin_comprobar";
export type DestinoSenal = "devolver" | "conservar";

export interface DatosReserva {
  estado: Estado;
  inicio: Date;
  fin: Date;
  plazoDesde: Date;
  venceEn: Date | null;
  propuestaPendiente: boolean;
  propuestaSenal: number | null;
  /** Céntimos. */
  senalImporte: number | null;
  senalDeclaradaEn: Date | null;
  senalRecibidaEn: Date | null;
  senalDestino: DestinoSenal | null;
  confirmadaEn: Date | null;
  asistenciaEn: Date | null;
  recordatorioEn: Date | null;
  sinRespuestaEn: Date | null;
  avisoMitadEn: Date | null;
  avisoSimpleEn: Date | null;
  canceladaPor: "cliente" | "productor" | null;
  tardia: boolean;
  motivo: string | null;
  causa: Causa | null;
  /** Condición que aceptó el cliente, aunque después cambien los ajustes. */
  cancelacionGratisH: number;
}

export type Accion =
  | { tipo: "confirmar" }
  | { tipo: "pedir_senal"; importe: number }
  | { tipo: "proponer"; inicio: Date; fin: Date; senal: number | null }
  | { tipo: "rechazar"; motivo: string | null }
  | { tipo: "senal_recibida" }
  | { tipo: "senal_no_llegada" }
  | { tipo: "cancelar"; por: "cliente" | "productor"; motivo: string | null }
  | { tipo: "no_presentado" }
  | { tipo: "aceptar_propuesta" }
  | { tipo: "rechazar_propuesta" }
  | { tipo: "he_pagado" }
  | { tipo: "asistire" }
  | { tipo: "caducar" }
  | { tipo: "realizar" }
  | { tipo: "avisar_mitad" }
  | { tipo: "recordar" }
  | { tipo: "avisar_sin_respuesta" }
  | { tipo: "aviso_simple" };

export type Aviso =
  | "confirmada_cliente"
  | "senal_cliente"
  | "propuesta_cliente"
  | "rechazada_cliente"
  | "caducada_cliente"
  | "caducada_productor"
  | "cancelada_cliente"
  | "cancelada_productor"
  | "propuesta_aceptada_productor"
  | "propuesta_rechazada_productor"
  | "pago_declarado_productor"
  | "pago_no_llegado_cliente"
  | "mitad_plazo_productor"
  | "recordatorio_cliente"
  | "sin_respuesta_productor"
  | "aviso_simple_cliente";

export interface Resultado {
  cambios: Partial<DatosReserva>;
  avisos: Aviso[];
}

/** La acción no procede. El mensaje se muestra tal cual a la persona. */
export class AccionNoPermitida extends Error {}

const no = (mensaje: string): never => {
  throw new AccionNoPermitida(mensaje);
};

export const estaVencida = (r: DatosReserva, ahora: Date) =>
  ESTADOS_PENDIENTES.includes(r.estado) && r.venceEn !== null && ahora >= r.venceEn;

export const pideAsistencia = (r: DatosReserva) => r.recordatorioEn !== null && r.asistenciaEn === null;

export function cancelacionConDevolucion(r: DatosReserva, ahora: Date): boolean {
  return r.inicio.getTime() - ahora.getTime() >= r.cancelacionGratisH * HORA;
}

export const mitadVencida = (r: DatosReserva, ahora: Date) =>
  r.estado === "solicitada" &&
  !r.propuestaPendiente &&
  r.avisoMitadEn === null &&
  r.venceEn !== null &&
  ahora < r.venceEn &&
  ahora >= mitadDelPlazo(r.plazoDesde, r.venceEn);

const confirmadaConAntelacion = (r: DatosReserva, reglas: Reglas) =>
  r.confirmadaEn !== null && r.confirmadaEn <= sumarHoras(r.inicio, -reglas.recordatorioH);

export const tocaRecordar = (r: DatosReserva, ahora: Date, reglas: Reglas) =>
  r.estado === "confirmada" &&
  r.recordatorioEn === null &&
  confirmadaConAntelacion(r, reglas) &&
  ahora < r.inicio &&
  ahora >= sumarHoras(r.inicio, -reglas.recordatorioH);

export const tocaAvisarSinRespuesta = (r: DatosReserva, ahora: Date) =>
  r.estado === "confirmada" &&
  pideAsistencia(r) &&
  r.sinRespuestaEn === null &&
  ahora < r.inicio &&
  ahora >= sumarHoras(r.recordatorioEn!, HORAS_SIN_RESPUESTA);

export const tocaAvisoSimple = (r: DatosReserva, ahora: Date, reglas: Reglas) => {
  const momento = sumarHoras(r.inicio, -HORAS_AVISO_SIMPLE);
  return (
    r.estado === "confirmada" &&
    r.avisoSimpleEn === null &&
    r.recordatorioEn === null &&
    r.confirmadaEn !== null &&
    !confirmadaConAntelacion(r, reglas) &&
    r.confirmadaEn < momento &&
    ahora >= momento &&
    ahora < r.inicio
  );
};

/**
 * Única puerta para cambiar el estado de una reserva. No toca la base de datos:
 * devuelve qué cambia y a quién hay que avisar.
 */
export function aplicar(r: DatosReserva, accion: Accion, ahora: Date, reglas: Reglas): Resultado {
  if (accion.tipo !== "caducar" && estaVencida(r, ahora)) {
    no("El plazo ha vencido y el hueco ha quedado libre.");
  }

  const confirmada = (extra: Partial<DatosReserva> = {}): Partial<DatosReserva> => ({
    estado: "confirmada",
    confirmadaEn: ahora,
    venceEn: null,
    propuestaPendiente: false,
    propuestaSenal: null,
    ...extra,
  });
  const pideSenal = (importe: number): Partial<DatosReserva> => ({
    estado: "esperando_senal",
    senalImporte: importe,
    plazoDesde: ahora,
    venceEn: plazoSenal(ahora, r.inicio, reglas),
    propuestaPendiente: false,
    propuestaSenal: null,
  });
  const exigirPorResponder = () => {
    if (r.estado !== "solicitada") no("Esta solicitud ya tiene respuesta.");
  };
  const exigirSinPropuesta = () => {
    if (r.propuestaPendiente) no("Falta que el cliente responda a la hora que propusiste.");
  };

  switch (accion.tipo) {
    case "confirmar":
      exigirPorResponder();
      exigirSinPropuesta();
      return { cambios: confirmada(), avisos: ["confirmada_cliente"] };

    case "pedir_senal":
      exigirPorResponder();
      exigirSinPropuesta();
      exigirImporte(accion.importe);
      return { cambios: pideSenal(accion.importe), avisos: ["senal_cliente"] };

    case "proponer": {
      exigirPorResponder();
      if (accion.senal !== null) exigirImporte(accion.senal);
      if (accion.inicio < sumarHoras(ahora, reglas.antelacionMinH))
        no(`La hora nueva debe estar al menos a ${reglas.antelacionMinH} horas.`);
      if (accion.fin <= accion.inicio) no("La hora de fin debe ser posterior a la de inicio.");
      if (accion.inicio.getTime() === r.inicio.getTime() && accion.fin.getTime() === r.fin.getTime())
        no("Elige una hora distinta de la que pidió el cliente.");
      return {
        cambios: {
          inicio: accion.inicio,
          fin: accion.fin,
          propuestaPendiente: true,
          propuestaSenal: accion.senal,
          plazoDesde: ahora,
          venceEn: plazoRespuesta(ahora, accion.inicio, reglas),
        },
        avisos: ["propuesta_cliente"],
      };
    }

    case "rechazar":
      exigirPorResponder();
      return {
        cambios: { estado: "rechazada", motivo: accion.motivo, venceEn: null, propuestaPendiente: false },
        avisos: ["rechazada_cliente"],
      };

    case "senal_recibida":
      if (r.estado !== "esperando_senal") no("Esta reserva no está esperando una señal.");
      return { cambios: confirmada({ senalRecibidaEn: ahora }), avisos: ["confirmada_cliente"] };

    case "senal_no_llegada":
      if (r.estado !== "esperando_senal" || !r.senalDeclaradaEn)
        no("El cliente no ha indicado que haya pagado.");
      return {
        cambios: {
          senalDeclaradaEn: null,
          plazoDesde: ahora,
          venceEn: plazoSenalReabierto(ahora, r.inicio, reglas),
        },
        avisos: ["pago_no_llegado_cliente"],
      };

    case "cancelar": {
      if (!["solicitada", "esperando_senal", "confirmada"].includes(r.estado))
        no("Esta reserva ya está cerrada.");
      if (ahora >= r.inicio) no("La sesión ya ha empezado y no se puede cancelar.");
      const pagada = r.senalRecibidaEn !== null || r.senalDeclaradaEn !== null;
      const tarde =
        accion.por === "cliente" && r.estado === "confirmada" && !cancelacionConDevolucion(r, ahora);
      return {
        cambios: {
          estado: "cancelada",
          canceladaPor: accion.por,
          tardia: tarde,
          motivo: accion.motivo,
          venceEn: null,
          propuestaPendiente: false,
          senalDestino: pagada ? (tarde ? "conservar" : "devolver") : null,
        },
        avisos: ["cancelada_cliente", "cancelada_productor"],
      };
    }

    case "no_presentado": {
      const limite = sumarHoras(r.fin, DIAS_PARA_MARCAR_AUSENCIA * 24);
      const pasada = r.estado === "realizada" || (r.estado === "confirmada" && ahora >= r.inicio);
      if (!pasada) no("Solo puedes marcarlo cuando la sesión haya empezado.");
      if (ahora > limite) no(`Han pasado más de ${DIAS_PARA_MARCAR_AUSENCIA} días desde la sesión.`);
      return {
        cambios: { estado: "no_presentado", senalDestino: r.senalRecibidaEn ? "conservar" : null },
        avisos: [],
      };
    }

    case "aceptar_propuesta":
      if (r.estado !== "solicitada" || !r.propuestaPendiente) no("No hay ninguna propuesta pendiente.");
      return r.propuestaSenal !== null
        ? { cambios: pideSenal(r.propuestaSenal), avisos: ["senal_cliente", "propuesta_aceptada_productor"] }
        : { cambios: confirmada(), avisos: ["confirmada_cliente", "propuesta_aceptada_productor"] };

    case "rechazar_propuesta":
      if (r.estado !== "solicitada" || !r.propuestaPendiente) no("No hay ninguna propuesta pendiente.");
      return {
        cambios: { estado: "cancelada", canceladaPor: "cliente", venceEn: null, propuestaPendiente: false },
        avisos: ["propuesta_rechazada_productor"],
      };

    case "he_pagado":
      if (r.estado !== "esperando_senal") no("Esta reserva no está esperando una señal.");
      if (r.senalDeclaradaEn) no("Ya habías avisado del pago.");
      return {
        cambios: { senalDeclaradaEn: ahora, venceEn: plazoReclamacion(r.inicio) },
        avisos: ["pago_declarado_productor"],
      };

    case "asistire":
      if (r.estado !== "confirmada" || r.recordatorioEn === null) no("No hace falta que confirmes nada.");
      if (ahora >= r.inicio) no("La sesión ya ha empezado.");
      return { cambios: { asistenciaEn: ahora }, avisos: [] };

    case "caducar":
      if (!estaVencida(r, ahora)) no("El plazo todavía no ha vencido.");
      return {
        cambios: {
          estado: "caducada",
          venceEn: null,
          propuestaPendiente: false,
          causa:
            r.estado === "solicitada"
              ? r.propuestaPendiente
                ? "propuesta_sin_respuesta"
                : "sin_respuesta"
              : r.senalDeclaradaEn
                ? "pago_sin_comprobar"
                : "senal_vencida",
        },
        avisos: ["caducada_cliente", "caducada_productor"],
      };

    case "realizar":
      if (r.estado !== "confirmada" || ahora < r.fin) no("La sesión no ha terminado.");
      return { cambios: { estado: "realizada" }, avisos: [] };

    case "avisar_mitad":
      if (!mitadVencida(r, ahora)) no("Todavía no toca avisar.");
      return { cambios: { avisoMitadEn: ahora }, avisos: ["mitad_plazo_productor"] };

    case "recordar":
      if (!tocaRecordar(r, ahora, reglas)) no("Todavía no toca recordar.");
      return { cambios: { recordatorioEn: ahora }, avisos: ["recordatorio_cliente"] };

    case "avisar_sin_respuesta":
      if (!tocaAvisarSinRespuesta(r, ahora)) no("Todavía no toca avisar.");
      return { cambios: { sinRespuestaEn: ahora }, avisos: ["sin_respuesta_productor"] };

    case "aviso_simple":
      if (!tocaAvisoSimple(r, ahora, reglas)) no("Todavía no toca avisar.");
      return { cambios: { avisoSimpleEn: ahora }, avisos: ["aviso_simple_cliente"] };
  }
}

function exigirImporte(centimos: number) {
  if (!Number.isInteger(centimos) || centimos <= 0) no("Escribe un importe para la señal mayor que cero.");
}

/** Acciones automáticas que tocan ahora, en orden. */
export function accionAutomatica(r: DatosReserva, ahora: Date, reglas: Reglas): Accion | null {
  if (estaVencida(r, ahora)) return { tipo: "caducar" };
  if (r.estado === "confirmada" && ahora >= r.fin) return { tipo: "realizar" };
  if (mitadVencida(r, ahora)) return { tipo: "avisar_mitad" };
  if (tocaRecordar(r, ahora, reglas)) return { tipo: "recordar" };
  if (tocaAvisarSinRespuesta(r, ahora)) return { tipo: "avisar_sin_respuesta" };
  if (tocaAvisoSimple(r, ahora, reglas)) return { tipo: "aviso_simple" };
  return null;
}
