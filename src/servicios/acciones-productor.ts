import { DateTime } from "luxon";
import { z } from "zod";
import type { Accion } from "@/dominio/transiciones";
import { leerAjustes, type Ctx } from "./contexto";
import { importe } from "./formularios";
import { DatosNoValidos } from "./reservas";

const texto = (d: FormData, campo: string) => String(d.get(campo) ?? "").trim();
const motivo = (d: FormData) => z.string().max(500, "El mensaje es demasiado largo.").parse(texto(d, "motivo")) || null;

/** Convierte lo que envía un formulario del productor en una acción. No comprueba permisos. */
export async function leerAccion(ctx: Ctx, nombre: string, d: FormData): Promise<Accion> {
  switch (nombre) {
    case "confirmar":
    case "senal_recibida":
    case "senal_no_llegada":
    case "no_presentado":
      return { tipo: nombre };
    case "pedir_senal":
      if (!(await leerAjustes(ctx)).usaSenal) throw new DatosNoValidos("Para pedir una señal, actívala antes en Ajustes.");
      return { tipo: nombre, importe: importe.parse(texto(d, "importe")) };
    case "rechazar":
      return { tipo: nombre, motivo: motivo(d) };
    case "cancelar":
      return { tipo: nombre, por: "productor", motivo: motivo(d), aPeticion: d.has("a_peticion") };
    case "proponer": {
      const { reglas, usaSenal } = await leerAjustes(ctx);
      const inicio = DateTime.fromISO(`${texto(d, "fecha")}T${texto(d, "hora")}`, { zone: reglas.zona });
      const minutos = Number(texto(d, "minutos"));
      if (!inicio.isValid || !(minutos > 0 && minutos <= 24 * 60)) throw new DatosNoValidos("Elige un día y una hora.");
      const senal = usaSenal && texto(d, "importe");
      return {
        tipo: nombre,
        inicio: inicio.toJSDate(),
        fin: inicio.plus({ minutes: minutos }).toJSDate(),
        senal: senal ? importe.parse(senal) : null,
      };
    }
    default:
      throw new DatosNoValidos("No se reconoce la acción.");
  }
}
