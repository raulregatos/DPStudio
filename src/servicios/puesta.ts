import { and, eq } from "drizzle-orm";
import { tiposSesion } from "@/db/esquema";
import { delEstudio, esBeta, type Ajustes, type Ctx } from "./contexto";

export interface Falta {
  texto: string;
  /** Parte de Ajustes donde se arregla. */
  donde: "calendario" | "sesiones" | "horario" | "senal" | "pagina";
}

/** Lo que falta para poder recibir solicitudes. Con algo a medias, al cliente le llegarían emails sin dirección o sin forma de pagar. */
export async function faltaPorHacer(ctx: Ctx, a: Ajustes): Promise<Falta[]> {
  const sesiones = await ctx.db.select({ id: tiposSesion.id }).from(tiposSesion).where(and(delEstudio(ctx, tiposSesion), eq(tiposSesion.activo, true))).limit(1);
  const falta: (Falta | false)[] = [
    esBeta() && !ctx.google && { texto: "Conecta tu Google Calendar", donde: "calendario" },
    sesiones.length === 0 && { texto: "Añade al menos un tipo de sesión", donde: "sesiones" },
    Object.values(a.reglas.horario).every((f) => f === null) && { texto: "Marca los días que abres", donde: "horario" },
    a.usaSenal && !a.instruccionesSenal && { texto: "Explica cómo enviarte la señal", donde: "senal" },
    !a.productor && { texto: "Pon tu nombre", donde: "pagina" },
    !a.instagram && { texto: "Pon tu Instagram", donde: "pagina" },
    !a.direccion && { texto: "Escribe la dirección del estudio", donde: "pagina" },
  ];
  return falta.filter((f) => f !== false);
}
