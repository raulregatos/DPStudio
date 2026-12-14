"use server";

import { eq, gt, ne, sql } from "drizzle-orm";
import { DateTime } from "luxon";
import { revalidatePath } from "next/cache";
import type { Respuesta } from "@/componentes/formulario";
import { ajustes, calendarioSimulado, clientes, codigosAcceso, correos, entorno, invitaciones, reservas, sesionesProductor } from "@/db/esquema";
import { claveCaido } from "@/integraciones/calendario";
import { baseDe, esLocal, estudioDePruebas, leerAjustes, type Ctx } from "@/servicios/contexto";
import { mensajeDeError } from "@/servicios/formularios";
import { DatosNoValidos } from "@/servicios/reservas";
import { ejecutarTareas, ejecutarTodas } from "@/servicios/tareas";

/** Sobre el estudio con el que se está probando, que siempre es el de ejemplo. */
async function local(hacer: (ctx: Ctx) => Promise<string>): Promise<Respuesta> {
  if (!esLocal()) return { error: "No disponible." };
  try {
    return { hecho: await hacer(await estudioDePruebas()) };
  } catch (e) {
    return { error: mensajeDeError(e) };
  } finally {
    revalidatePath("/", "layout");
  }
}

/** Avanza hora a hora, pasando la tarea periódica en cada una, como si el tiempo corriera de verdad. */
export const accionAdelantar = async (horas: number) =>
  local(async (ctx) => {
    if (!Number.isInteger(horas) || horas < 1 || horas > 24 * 14) throw new DatosNoValidos("Tiempo no válido.");
    for (let i = 0; i < horas; i++) {
      await ctx.db
        .insert(entorno)
        .values({ clave: "reloj_desfase_ms", valor: "3600000" })
        .onConflictDoUpdate({
          target: entorno.clave,
          set: { valor: sql`(${entorno.valor}::bigint + 3600000)::text` },
        });
      await ejecutarTodas(await baseDe(ctx.db));
    }
    return horas === 1 ? "Ha pasado una hora." : `Han pasado ${horas} horas.`;
  });

export const accionAnotar = async (_: Respuesta, d: FormData) =>
  local(async (ctx) => {
    const { reglas } = await leerAjustes(ctx);
    const inicio = DateTime.fromISO(`${d.get("fecha")}T${d.get("hora")}`, { zone: reglas.zona });
    const horas = Number(d.get("horas"));
    if (!inicio.isValid || !(horas > 0 && horas <= 24)) throw new DatosNoValidos("Elige día, hora y duración.");
    await ctx.db.insert(calendarioSimulado).values({
      estudioId: ctx.estudio,
      titulo: String(d.get("titulo") || "Ocupado").slice(0, 100),
      inicio: inicio.toJSDate(),
      fin: inicio.plus({ hours: horas }).toJSDate(),
    });
    return "Apuntado en el calendario.";
  });

export const accionBorrarEvento = async (id: string) =>
  local(async (ctx) => {
    await ctx.db.delete(calendarioSimulado).where(eq(calendarioSimulado.id, id));
    await ejecutarTareas(ctx);
    return "Borrado del calendario.";
  });

export const accionMoverEvento = async (id: string) =>
  local(async (ctx) => {
    await ctx.db
      .update(calendarioSimulado)
      .set({
        inicio: sql`${calendarioSimulado.inicio} + interval '1 hour'`,
        fin: sql`${calendarioSimulado.fin} + interval '1 hour'`,
      })
      .where(eq(calendarioSimulado.id, id));
    await ejecutarTareas(ctx);
    return "Movido una hora.";
  });

export const accionConexion = async (caida: boolean) =>
  local(async (ctx) => {
    if (caida) await ctx.db.insert(entorno).values({ clave: claveCaido(ctx.estudio), valor: "1" }).onConflictDoNothing();
    else await ctx.db.delete(entorno).where(eq(entorno.clave, claveCaido(ctx.estudio)));
    await ejecutarTareas(ctx);
    return caida ? "Calendario desconectado." : "Calendario conectado.";
  });

/** Borra reservas, mensajes, calendario y los demás estudios. Los ajustes y la conexión con Google se conservan. */
export const accionVaciar = async () =>
  local(async (ctx) => {
    const { db } = ctx;
    if (ctx.google) {
      // En un calendario de verdad no se dejan sesiones de prueba. Si falla, no se borra nada.
      const activas = await db.select({ id: reservas.id }).from(reservas).where(gt(reservas.fin, ctx.ahora));
      for (const { id } of activas) await ctx.calendario.borrar(id);
    }
    await db.delete(ajustes).where(ne(ajustes.id, ctx.estudio));
    await db.delete(invitaciones);
    await db.delete(clientes);
    await db.delete(correos);
    await db.delete(codigosAcceso);
    await db.delete(calendarioSimulado);
    await db.delete(sesionesProductor);
    await db.delete(entorno).where(eq(entorno.clave, "reloj_desfase_ms"));
    await db.delete(entorno).where(eq(entorno.clave, claveCaido(ctx.estudio)));
    return "Todo vacío y el reloj en hora.";
  });
