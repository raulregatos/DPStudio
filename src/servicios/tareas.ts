import { and, eq, inArray, lt, notExists, or, gte, isNull } from "drizzle-orm";
import { clientes, codigosAcceso, correos, reservas, sesionesProductor } from "@/db/esquema";
import { ESTADOS_QUE_BLOQUEAN } from "@/dominio/tipos";
import { accionAutomatica, AccionNoPermitida } from "@/dominio/transiciones";
import { CalendarioNoDisponible } from "@/integraciones/calendario";
import { buscarDesajustes, sincronizar } from "./agenda";
import { enviarPendientes, guardarAviso } from "./avisos";
import { esBeta, leerAjustes, type Ctx } from "./contexto";
import { PLANTILLAS } from "./plantillas";
import { ejecutar, haceMeses } from "./reservas";

const DIA = 86_400_000;

/**
 * Pasada periódica. Se puede repetir o solapar sin efectos: cada acción comprueba
 * de nuevo si toca, y cada aviso tiene una clave única.
 */
export async function ejecutarTareas(ctx: Ctx) {
  await avanzarReservas(ctx);
  await revisarCalendario(ctx);
  await limpiar(ctx);
  await enviarPendientes(ctx);
}

async function avanzarReservas(ctx: Ctx) {
  const { reglas } = await leerAjustes(ctx.db);
  const activas = await ctx.db.select().from(reservas).where(inArray(reservas.estado, ESTADOS_QUE_BLOQUEAN));
  for (let r of activas) {
    // Pueden tocar varias seguidas si la tarea ha estado parada.
    for (let accion = accionAutomatica(r, ctx.ahora, reglas); accion; accion = accionAutomatica(r, ctx.ahora, reglas)) {
      try {
        r = await ejecutar(ctx, r.id, accion);
      } catch (e) {
        if (!(e instanceof AccionNoPermitida)) console.error(`Fallo al procesar la reserva ${r.id}`, e);
        break;
      }
    }
  }
}

async function revisarCalendario(ctx: Ctx) {
  const a = await leerAjustes(ctx.db);
  const pendientes = await ctx.db.select({ id: reservas.id }).from(reservas).where(eq(reservas.calendarioPendiente, true));
  for (const { id } of pendientes) await sincronizar(ctx, id);
  try {
    // Comprueba la conexión aunque no haya reservas.
    await ctx.calendario.eventos(ctx.ahora, new Date(ctx.ahora.getTime() + 1));
    for (const { id, desajuste } of await buscarDesajustes(ctx)) {
      await ctx.db.transaction(async (tx) => {
        const [r] = await tx.select().from(reservas).where(eq(reservas.id, id)).for("update");
        if (!r || r.calendarioPendiente) return;
        const [nueva] = await tx
          .update(reservas)
          .set({ desajuste, version: r.version + 1 })
          .where(eq(reservas.id, id))
          .returning();
        const [c] = await tx.select().from(clientes).where(eq(clientes.id, r.clienteId));
        if (desajuste) await guardarAviso(tx, ctx, a, nueva, c, "desajuste_productor");
      });
    }
  } catch (e) {
    if (!(e instanceof CalendarioNoDisponible)) throw e;
    if (esBeta() && !ctx.google) return; // Aún no se ha conectado ninguno: no hay nada que avisar.
    const { asunto, cuerpo } = a.textos.calendario_caido_productor ?? PLANTILLAS.calendario_caido_productor;
    await ctx.db
      .insert(correos)
      .values({
        clave: `calendario:${ctx.ahora.toISOString().slice(0, 10)}`, // uno al día como mucho
        para: a.emailProductor,
        asunto,
        cuerpo,
        botones: [{ texto: "Ir a Ajustes", url: `${ctx.urlBase}/panel/ajustes` }],
        creadoEn: ctx.ahora,
      })
      .onConflictDoNothing();
  }
}

/** Borra accesos gastados y a los clientes sin actividad en el periodo de conservación. */
async function limpiar(ctx: Ctx) {
  const { reglas } = await leerAjustes(ctx.db);
  const limite = haceMeses(ctx.ahora, reglas.conservacionMeses);
  const hace30Dias = new Date(ctx.ahora.getTime() - 30 * DIA);
  await ctx.db.delete(sesionesProductor).where(lt(sesionesProductor.caducaEn, ctx.ahora));
  await ctx.db.delete(codigosAcceso).where(lt(codigosAcceso.creadoEn, new Date(ctx.ahora.getTime() - DIA)));
  await ctx.db.delete(correos).where(and(isNull(correos.reservaId), lt(correos.creadoEn, hace30Dias)));
  await ctx.db.delete(reservas).where(and(lt(reservas.fin, limite), lt(reservas.creadaEn, limite)));
  await ctx.db.delete(clientes).where(
    and(
      lt(clientes.creadoEn, limite),
      notExists(
        ctx.db
          .select()
          .from(reservas)
          .where(and(eq(reservas.clienteId, clientes.id), or(gte(reservas.fin, limite), gte(reservas.creadaEn, limite)))),
      ),
    ),
  );
}
